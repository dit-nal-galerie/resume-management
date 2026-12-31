<?php
namespace App\Services;

use PDO;
use PDOException;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\ResponseInterface as Response;

class ResumeService
{
  private AuditLogger $audit;

  public function __construct(private PDO $db, ?AuditLogger $audit = null)
  {
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $this->audit = $audit ?? new AuditLogger($db);
  }

  /* ----------------------------------------------------------------------
   * Helpers
   * -------------------------------------------------------------------- */

  /** A new resume needs exactly one profile; JWT identities are always login IDs. */
  private function profileIds(int $loginid): array
  {
    $st = $this->db->prepare('SELECT userid FROM users WHERE loginid=:loginid');
    $st->execute(['loginid' => $loginid]);
    return array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
  }

  /** Legacy list resolver; the list read is handled separately in SCRUM-102. */
  private function resolveUserIds(int $id): ?array
  {
    $st = $this->db->prepare(
      'SELECT userid, loginid FROM users WHERE userid=:id OR loginid=:id LIMIT 1',
    );
    $st->execute(['id' => $id]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    return $row ? ['userid' => (int) $row['userid'], 'loginid' => (int) $row['loginid']] : null;
  }

  private function requireOwnedRecord(string $table, string $key, int $id, int $loginid): void
  {
    // Both identifiers are internal constants, never supplied by a request.
    $st = $this->db->prepare("SELECT 1 FROM $table WHERE $key=:id AND ref=:loginid");
    $st->execute(['id' => $id, 'loginid' => $loginid]);
    if (!$st->fetchColumn()) {
      throw new \DomainException('backend.error.auth.noPermission');
    }
  }

  /** INSERT/UPDATE companies (companies.ref = loginid). Rückgabe companyId|null */
  private function upsertCompany(?array $company, int $loginid): ?int
  {
    if (!$company) {
      return null;
    }

    $companyId = isset($company['companyId']) ? (int) $company['companyId'] : 0;
    $name = $company['name'] ?? null;
    $city = $company['city'] ?? null;
    $street = $company['street'] ?? null;
    $houseNumber = $company['houseNumber'] ?? null;
    $postalCode = $company['postalCode'] ?? null;
    // (int)(bool) statt des doppelten "!": expliziter Bool-Cast (S2761). DB: isrecruter
    $isrecruter = isset($company['isRecruter']) ? (int) (bool) $company['isRecruter'] : 0;

    if ($companyId > 0) {
      $this->requireOwnedRecord('companies', 'companyId', $companyId, $loginid);
      $sql = "UPDATE companies
                    SET name=:name, city=:city, street=:street, houseNumber=:houseNumber,
                        postalCode=:postalCode, isrecruter=:isrecruter
                    WHERE companyId=:companyId AND ref=:ref";
      $st = $this->db->prepare($sql);
      $st->execute(
        compact(
          'name',
          'city',
          'street',
          'houseNumber',
          'postalCode',
          'isrecruter',
          'companyId',
        ) + ['ref' => $loginid],
      );
      return $companyId;
    }

    if (!$name) {
      return null;
    }

    $sql = "INSERT INTO companies (name, city, street, houseNumber, postalCode, isrecruter, ref)
                VALUES (:name,:city,:street,:houseNumber,:postalCode,:isrecruter,:ref)";
    $st = $this->db->prepare($sql);
    $st->execute([
      'name' => $name,
      'city' => $city,
      'street' => $street,
      'houseNumber' => $houseNumber,
      'postalCode' => $postalCode,
      'isrecruter' => $isrecruter,
      'ref' => $loginid,
    ]);
    return (int) $this->db->lastInsertId();
  }

  /**
   * INSERT/UPDATE contacts (PK: contacts.contactid, contacts.ref = loginid).
   * anrede ist NOT NULL → Default 0.
   */
  private function upsertContact(?array $contact, ?int $companyId, int $loginid): ?int
  {
    if (!$contact || !$companyId) {
      return null;
    }

    $contactid = isset($contact['contactid'])
      ? (int) $contact['contactid']
      : (isset($contact['contactId'])
        ? (int) $contact['contactId']
        : 0);

    $anrede = isset($contact['anrede']) ? (int) $contact['anrede'] : 0; // Default 0
    $title = $contact['title'] ?? null;
    $vorname = $contact['vorname'] ?? null;
    $zusatz = $contact['zusatzname'] ?? null;
    $name = $contact['name'] ?? null;
    $email = $contact['email'] ?? null;
    $phone = $contact['phone'] ?? null;
    $mobile = $contact['mobile'] ?? null;

    if ($contactid > 0) {
      $this->requireOwnedRecord('contacts', 'contactid', $contactid, $loginid);
      $sql = "UPDATE contacts
                    SET anrede=:anrede, title=:title, vorname=:vorname, zusatzname=:zusatzname,
                        name=:name, email=:email, phone=:phone, mobile=:mobile,
                        company=:company, ref=:ref
                    WHERE contactid=:contactid AND ref=:owner";
      $st = $this->db->prepare($sql);
      $st->execute([
        'anrede' => $anrede,
        'title' => $title,
        'vorname' => $vorname,
        'zusatzname' => $zusatz,
        'name' => $name,
        'email' => $email,
        'phone' => $phone,
        'mobile' => $mobile,
        'company' => $companyId,
        'ref' => $loginid,
        'contactid' => $contactid,
        'owner' => $loginid,
      ]);
      return $contactid;
    }

    if (!$name && !$email) {
      return null;
    }

    $sql = "INSERT INTO contacts (anrede,title,vorname,zusatzname,name,email,phone,mobile,company,ref)
                VALUES (:anrede,:title,:vorname,:zusatzname,:name,:email,:phone,:mobile,:company,:ref)";
    $st = $this->db->prepare($sql);
    $st->execute([
      'anrede' => $anrede,
      'title' => $title,
      'vorname' => $vorname,
      'zusatzname' => $zusatz,
      'name' => $name,
      'email' => $email,
      'phone' => $phone,
      'mobile' => $mobile,
      'company' => $companyId,
      'ref' => $loginid,
    ]);
    return (int) $this->db->lastInsertId();
  }

  private function insertHistory(int $resumeId, int $stateId, string $date): void
  {
    $st = $this->db->prepare(
      'INSERT INTO history (resumeid, stateid, date) VALUES (:rid,:sid,:dt)',
    );
    $st->execute(['rid' => $resumeId, 'sid' => $stateId, 'dt' => $date]);
  }

  private function statusError(Response $response, int $status, string $key): Response
  {
    $response->getBody()->write(json_encode(['success' => false, 'error' => $key]));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }

  private function databaseError(Response $response): Response
  {
    // Never log driver messages, SQL, bound values or request data.
    error_log('ResumeService: database operation failed');
    return $this->statusError($response, 500, 'backend.error.database');
  }

  private function rollbackSafely(): void
  {
    try {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
    } catch (\Throwable $e) {
      error_log('ResumeService: transaction rollback failed');
    }
  }

  private function validNestedRecords(array $data): bool
  {
    foreach (['company', 'recrutingCompany', 'contactCompany', 'contactRecrutingCompany'] as $key) {
      if (!array_key_exists($key, $data) || $data[$key] === null) {
        continue;
      }
      if (!is_array($data[$key])) {
        return false;
      }
      foreach ($data[$key] as $value) {
        if ($value !== null && !is_scalar($value)) {
          return false;
        }
      }
    }
    return true;
  }

  private function isStatusId(mixed $value): bool
  {
    return (is_int($value) && $value >= 0) ||
      (is_string($value) &&
        ctype_digit($value) &&
        filter_var($value, FILTER_VALIDATE_INT) !== false);
  }

  private function stateExists(int $stateId): bool
  {
    $st = $this->db->prepare('SELECT 1 FROM states WHERE stateid=:stateid');
    $st->bindValue(':stateid', $stateId, PDO::PARAM_INT);
    $st->execute();
    return (bool) $st->fetchColumn();
  }

  /**
   * Reads derive status from the latest history ID, or zero if there is none.
   * Lock the application before checking both representations in a write transaction.
   */
  private function lockConsistentStatus(int $resumeId, int $loginid): int
  {
    $lock = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
    $st = $this->db->prepare(
      'SELECT r.stateId FROM resumes r JOIN users u ON u.userid=r.ref WHERE r.resumeId=:id AND u.loginid=:loginid' .
        $lock,
    );
    $st->execute(['id' => $resumeId, 'loginid' => $loginid]);
    $row = $st->fetch(PDO::FETCH_NUM);
    if ($row === false) {
      throw new \DomainException('backend.error.auth.noPermission');
    }

    $history = $this->db->prepare(
      'SELECT stateid FROM history WHERE resumeid=:id ORDER BY historyid DESC LIMIT 1' . $lock,
    );
    $history->execute(['id' => $resumeId]);
    $latest = $history->fetch(PDO::FETCH_NUM);
    $current = (int) ($row[0] ?? 0);
    if ($current !== (int) ($latest[0] ?? 0)) {
      throw new \UnexpectedValueException('backend.error.conflict.statusOutOfSync');
    }
    return $current;
  }

  private function statusConflict(Response $response, \UnexpectedValueException $e): Response
  {
    $key =
      $e->getMessage() === 'backend.error.conflict.statusOutOfSync'
        ? 'backend.error.conflict.statusOutOfSync'
        : 'backend.error.conflict.statusChanged';
    return $this->statusError($response, 409, $key);
  }

  /* ----------------------------------------------------------------------
   * Queries
   * -------------------------------------------------------------------- */

  /** GET /getResumesWithUsers */
  public function getResumesWithUsers(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    $profileIds = $this->profileIds((int) $loginid);
    if (!$profileIds) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    if (count($profileIds) !== 1) {
      return $this->statusError($response, 409, 'backend.error.conflict.ambiguousProfile');
    }
    $sql = <<<'SQL'
    SELECT
        r.resumeId,
        r.ref,
        r.position,
        COALESCE(hs.stateId, 0) AS stateId,
        s.text      AS stateText,
        r.link,
        r.comment,
        r.created,
        c1.companyId              AS companyId,
        c1.name                   AS companyName,
        c1.city                   AS companyCity,
        c1.street                 AS companyStreet,
        c1.houseNumber            AS companyHouseNumber,
        c1.postalCode             AS companyPostalCode,
        c1.isrecruter             AS companyIsRecruter,
        c1.ref                    AS companyRef,
        c2.companyId              AS parentCompanyId,
        c2.name                   AS parentCompanyName,
        c2.city                   AS parentCompanyCity,
        c2.street                 AS parentCompanyStreet,
        c2.houseNumber            AS parentCompanyHouseNumber,
        c2.postalCode             AS parentCompanyPostalCode,
        c2.isrecruter             AS parentCompanyIsRecruter,
        c2.ref                    AS parentCompanyRef,

        -- Firmenkontakt (cc)
        cc.contactid              AS contactCompanyId,
        cc.anrede                 AS contactCompanyAnrede,
        cc.title                  AS contactCompanyTitle,
        cc.vorname                AS contactCompanyVorname,
        cc.zusatzname             AS contactCompanyZusatzname,
        cc.name                   AS contactCompanyName,
        cc.email                  AS contactCompanyEmail,
        cc.phone                  AS contactCompanyPhone,
        cc.mobile                 AS contactCompanyMobile,

        -- Recruiting-Kontakt (cp)
        cp.contactid              AS contactParentCompanyId,
        cp.anrede                 AS contactParentCompanyAnrede,
        cp.title                  AS contactParentCompanyTitle,
        cp.vorname                AS contactParentCompanyVorname,
        cp.zusatzname             AS contactParentCompanyZusatzname,
        cp.name                   AS contactParentCompanyName,
        cp.email                  AS contactParentCompanyEmail,
        cp.phone                  AS contactParentCompanyPhone,
        cp.mobile                 AS contactParentCompanyMobile

    FROM resumes r
    INNER JOIN users owner ON owner.userid = r.ref AND owner.loginid = :loginid
    LEFT JOIN (
        SELECT h1.resumeId, h1.stateId
        FROM history h1
        INNER JOIN (
            SELECT resumeId, MAX(historyid) AS maxHistoryId
            FROM history
            GROUP BY resumeId
        ) h2 ON h1.resumeId = h2.resumeId AND h1.historyid = h2.maxHistoryId
    ) hs ON r.resumeId = hs.resumeId
    LEFT JOIN states    s  ON COALESCE(hs.stateId, 0) = s.stateid
    LEFT JOIN companies c1 ON r.companyId             = c1.companyId AND c1.ref = :loginid
    LEFT JOIN companies c2 ON r.parentCompanyId       = c2.companyId AND c2.ref = :loginid
    LEFT JOIN contacts  cc ON r.contactCompanyId      = cc.contactid AND cc.ref = :loginid
    LEFT JOIN contacts  cp ON r.contactParentCompanyId= cp.contactid AND cp.ref = :loginid
    WHERE owner.loginid = :loginid
    SQL;

    $st = $this->db->prepare($sql);
    $st->execute(['loginid' => (int) $loginid]);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    $map = [];
    foreach ($rows as $row) {
      $id = (int) $row['resumeId'];
      if (!isset($map[$id])) {
        $map[$id] = [
          'resumeId' => $id,
          'ref' => (int) $row['ref'],
          'position' => $row['position'],
          'stateId' => isset($row['stateId']) ? (int) $row['stateId'] : 0,
          'stateText' => $row['stateText'] ?? null,
          'link' => $row['link'],
          'comment' => $row['comment'],
          'created' => $row['created'],
          'company' => $row['companyId']
            ? [
              'companyId' => (int) $row['companyId'],
              'name' => $row['companyName'],
              'city' => $row['companyCity'],
              'street' => $row['companyStreet'],
              'houseNumber' => $row['companyHouseNumber'],
              'postalCode' => $row['companyPostalCode'],
              'isRecruter' => (bool) $row['companyIsRecruter'],
              'ref' => (int) $row['companyRef'],
            ]
            : null,
          'recrutingCompany' => $row['parentCompanyId']
            ? [
              'companyId' => (int) $row['parentCompanyId'],
              'name' => $row['parentCompanyName'],
              'city' => $row['parentCompanyCity'],
              'street' => $row['parentCompanyStreet'],
              'houseNumber' => $row['parentCompanyHouseNumber'],
              'postalCode' => $row['parentCompanyPostalCode'],
              'isRecruter' => (bool) $row['parentCompanyIsRecruter'],
              'ref' => (int) $row['parentCompanyRef'],
            ]
            : null,
          'contactCompany' => null,
          'contactRecrutingCompany' => null,
        ];
      }
      if (!empty($row['contactCompanyId'])) {
        $map[$id]['contactCompany'] = [
          'contactid' => (int) $row['contactCompanyId'],
          'anrede' => (int) $row['contactCompanyAnrede'],
          'title' => $row['contactCompanyTitle'],
          'vorname' => $row['contactCompanyVorname'],
          'zusatzname' => $row['contactCompanyZusatzname'],
          'name' => $row['contactCompanyName'],
          'email' => $row['contactCompanyEmail'],
          'phone' => $row['contactCompanyPhone'],
          'mobile' => $row['contactCompanyMobile'],
        ];
      }
      if (!empty($row['contactParentCompanyId'])) {
        $map[$id]['contactRecrutingCompany'] = [
          'contactid' => (int) $row['contactParentCompanyId'],
          'anrede' => (int) $row['contactParentCompanyAnrede'],
          'title' => $row['contactParentCompanyTitle'],
          'vorname' => $row['contactParentCompanyVorname'],
          'zusatzname' => $row['contactParentCompanyZusatzname'],
          'name' => $row['contactParentCompanyName'],
          'email' => $row['contactParentCompanyEmail'],
          'phone' => $row['contactParentCompanyPhone'],
          'mobile' => $row['contactParentCompanyMobile'],
        ];
      }
    }

    $response->getBody()->write(json_encode(array_values($map)));
    return $response->withHeader('Content-Type', 'application/json');
  }

  /** Ein einzelnes Resume */
  public function getResumeById(int $resumeId, int $loginid): ?array
  {
    $profileIds = $this->profileIds($loginid);
    if (count($profileIds) !== 1) {
      return null;
    }

    $sql = <<<'SQL'
    SELECT
        r.resumeId,
        r.ref,
        r.position,
        COALESCE(hs.stateId, 0) AS stateId,
        s.text      AS stateText,
        r.link,
        r.comment,
        r.created,
        c1.companyId              AS companyId,
        c1.name                   AS companyName,
        c1.city                   AS companyCity,
        c1.street                 AS companyStreet,
        c1.houseNumber            AS companyHouseNumber,
        c1.postalCode             AS companyPostalCode,
        c1.isrecruter             AS companyIsRecruter,
        c1.ref                    AS companyRef,
        c2.companyId              AS parentCompanyId,
        c2.name                   AS parentCompanyName,
        c2.city                   AS parentCompanyCity,
        c2.street                 AS parentCompanyStreet,
        c2.houseNumber            AS parentCompanyHouseNumber,
        c2.postalCode             AS parentCompanyPostalCode,
        c2.isrecruter             AS parentCompanyIsRecruter,
        c2.ref                    AS parentCompanyRef,

        cc.contactid              AS contactCompanyId,
        cc.anrede                 AS contactCompanyAnrede,
        cc.title                  AS contactCompanyTitle,
        cc.vorname                AS contactCompanyVorname,
        cc.zusatzname             AS contactCompanyZusatzname,
        cc.name                   AS contactCompanyName,
        cc.email                  AS contactCompanyEmail,
        cc.phone                  AS contactCompanyPhone,
        cc.mobile                 AS contactCompanyMobile,

        cp.contactid              AS contactParentCompanyId,
        cp.anrede                 AS contactParentCompanyAnrede,
        cp.title                  AS contactParentCompanyTitle,
        cp.vorname                AS contactParentCompanyVorname,
        cp.zusatzname             AS contactParentCompanyZusatzname,
        cp.name                   AS contactParentCompanyName,
        cp.email                  AS contactParentCompanyEmail,
        cp.phone                  AS contactParentCompanyPhone,
        cp.mobile                 AS contactParentCompanyMobile

    FROM resumes r
    LEFT JOIN (
        SELECT h1.resumeId, h1.stateId
        FROM history h1
        INNER JOIN (
            SELECT resumeId, MAX(historyid) AS maxHistoryId
            FROM history
            GROUP BY resumeId
        ) h2 ON h1.resumeId = h2.resumeId AND h1.historyid = h2.maxHistoryId
    ) hs ON r.resumeId = hs.resumeId
    LEFT JOIN states    s  ON COALESCE(hs.stateId, 0) = s.stateid
    LEFT JOIN companies c1 ON r.companyId = c1.companyId AND c1.ref = :loginid
    LEFT JOIN companies c2 ON r.parentCompanyId = c2.companyId AND c2.ref = :loginid
    LEFT JOIN contacts  cc ON r.contactCompanyId = cc.contactid AND cc.ref = :loginid
    LEFT JOIN contacts  cp ON r.contactParentCompanyId = cp.contactid AND cp.ref = :loginid
    WHERE r.resumeId = :resumeId AND r.ref = :userid
    LIMIT 1
    SQL;

    $st = $this->db->prepare($sql);
    $st->execute(['resumeId' => $resumeId, 'userid' => $profileIds[0], 'loginid' => $loginid]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) {
      return null;
    }

    return [
      'resumeId' => (int) $row['resumeId'],
      'ref' => (int) $row['ref'],
      'position' => $row['position'],
      'stateId' => isset($row['stateId']) ? (int) $row['stateId'] : 0,
      'stateText' => $row['stateText'] ?? null,
      'link' => $row['link'],
      'comment' => $row['comment'],
      'created' => $row['created'],
      'company' => $row['companyId']
        ? [
          'companyId' => (int) $row['companyId'],
          'name' => $row['companyName'],
          'city' => $row['companyCity'],
          'street' => $row['companyStreet'],
          'houseNumber' => $row['companyHouseNumber'],
          'postalCode' => $row['companyPostalCode'],
          'isRecruter' => (bool) $row['companyIsRecruter'],
          'ref' => (int) $row['companyRef'],
        ]
        : null,
      'recrutingCompany' => $row['parentCompanyId']
        ? [
          'companyId' => (int) $row['parentCompanyId'],
          'name' => $row['parentCompanyName'],
          'city' => $row['parentCompanyCity'],
          'street' => $row['parentCompanyStreet'],
          'houseNumber' => $row['parentCompanyHouseNumber'],
          'postalCode' => $row['parentCompanyPostalCode'],
          'isRecruter' => (bool) $row['parentCompanyIsRecruter'],
          'ref' => (int) $row['parentCompanyRef'],
        ]
        : null,
      'contactCompany' => !empty($row['contactCompanyId'])
        ? [
          'contactid' => (int) $row['contactCompanyId'],
          'anrede' => (int) $row['contactCompanyAnrede'],
          'title' => $row['contactCompanyTitle'],
          'vorname' => $row['contactCompanyVorname'],
          'zusatzname' => $row['contactCompanyZusatzname'],
          'name' => $row['contactCompanyName'],
          'email' => $row['contactCompanyEmail'],
          'phone' => $row['contactCompanyPhone'],
          'mobile' => $row['contactCompanyMobile'],
        ]
        : null,
      'contactRecrutingCompany' => !empty($row['contactParentCompanyId'])
        ? [
          'contactid' => (int) $row['contactParentCompanyId'],
          'anrede' => (int) $row['contactParentCompanyAnrede'],
          'title' => $row['contactParentCompanyTitle'],
          'vorname' => $row['contactParentCompanyVorname'],
          'zusatzname' => $row['contactParentCompanyZusatzname'],
          'name' => $row['contactParentCompanyName'],
          'email' => $row['contactParentCompanyEmail'],
          'phone' => $row['contactParentCompanyPhone'],
          'mobile' => $row['contactParentCompanyMobile'],
        ]
        : null,
    ];
  }

  /** States-Liste */
  public function getStates(Request $request, Response $response): Response
  {
    $st = $this->db->query('SELECT stateid, text FROM states ORDER BY stateid ASC');
    $response->getBody()->write(json_encode($st->fetchAll(PDO::FETCH_ASSOC)));
    return $response->withHeader('Content-Type', 'application/json');
  }

  /* ----------------------------------------------------------------------
   * Mutations
   * -------------------------------------------------------------------- */

  /**
   * Speichern/Update eines Resumes (inkl. Companies/Contacts).
   * ref kommt NUR aus JWT.
   */
  /*
   * Speichern/Update eines Resumes (inkl. Companies/Contacts).
   * ref kommt NUR aus JWT.
   */
  public function updateOrCreateResume(Request $request, Response $response): Response
  {
    try {
      return $this->saveResume($request, $response);
    } catch (\Throwable $e) {
      $this->rollbackSafely();
      return $this->databaseError($response);
    }
  }

  private function saveResume(Request $request, Response $response): Response
  {
    if (!AuthService::expectedSessionMatches($request)) {
      return $this->statusError($response, 409, 'backend.error.conflict.sessionChanged');
    }
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      $response->getBody()->write(
        json_encode([
          'success' => false,
          'error' => 'backend.error.auth.unauthorized',
        ]),
      );
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    $profiles = $this->profileIds((int) $loginid);
    if (!$profiles) {
      $response->getBody()->write(
        json_encode([
          'success' => false,
          'error' => 'backend.error.auth.unauthorized',
        ]),
      );
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    if (count($profiles) !== 1) {
      $response
        ->getBody()
        ->write(
          json_encode(['success' => false, 'error' => 'backend.error.conflict.ambiguousProfile']),
        );
      return $response->withStatus(409)->withHeader('Content-Type', 'application/json');
    }
    $data = (array) $request->getParsedBody();
    if (!$this->validNestedRecords($data)) {
      return $this->statusError($response, 400, 'backend.error.validation.missingData');
    }
    if (array_key_exists('stateId', $data)) {
      if (!$this->isStatusId($data['stateId'])) {
        return $this->statusError($response, 400, 'backend.error.validation.missingData');
      }
      if (!$this->stateExists((int) $data['stateId'])) {
        return $this->statusError($response, 400, 'backend.error.validation.invalidState');
      }
    }

    $company = $data['company'] ?? null;
    $recrutingCompany = $data['recrutingCompany'] ?? null;
    $contactCompany = $data['contactCompany'] ?? null;
    $contactRecrutingCompany = $data['contactRecrutingCompany'] ?? null;

    $position = $data['position'] ?? null;
    $stateId = isset($data['stateId']) ? (int) $data['stateId'] : 0;
    $link = $data['link'] ?? null;
    $comment = $data['comment'] ?? null;

    $resumeId = isset($data['resumeId']) ? (int) $data['resumeId'] : 0;
    $isNew = $resumeId <= 0;
    $hasBaseline = !$isNew && array_key_exists('expectedStateId', $data);
    $expectedState = null;
    if ($hasBaseline) {
      $rawExpected = $data['expectedStateId'];
      if (
        !$this->isStatusId($rawExpected) ||
        (array_key_exists('stateId', $data) && !$this->isStatusId($data['stateId']))
      ) {
        return $this->statusError($response, 400, 'backend.error.validation.missingData');
      }
      $expectedState = (int) $rawExpected;
    }
    $changeStatus = $hasBaseline && isset($data['stateId']) && $stateId !== $expectedState;
    // Legacy full-form saves without a baseline may only preserve their
    // submitted status; guard it against concurrent/stale status changes.
    $guardStatus = $changeStatus
      ? $expectedState
      : (!$hasBaseline && isset($data['stateId'])
        ? $stateId
        : null);
    if ($resumeId > 0) {
      $owned = $this->db->prepare(
        'SELECT r.ref FROM resumes r JOIN users u ON u.userid=r.ref WHERE r.resumeId=:id AND u.loginid=:loginid',
      );
      $owned->execute(['id' => $resumeId, 'loginid' => $loginid]);
      $userid = $owned->fetchColumn();
      if ($userid === false) {
        return $this->statusError($response, 404, 'backend.error.notFound.applicationNotFound');
      }
      $userid = (int) $userid;
    } else {
      $userid = $profiles[0];
    }

    $this->db->beginTransaction();
    try {
      $currentStatus = $stateId;
      if (!$isNew) {
        $currentStatus = $this->lockConsistentStatus($resumeId, (int) $loginid);
      }
      // Firmen + Kontakte aktualisieren / anlegen
      $companyId = $this->upsertCompany($company, $loginid);
      $recrutingCompanyId = $this->upsertCompany($recrutingCompany, $loginid);

      $contactCompanyId = $this->upsertContact($contactCompany, $companyId, $loginid);
      $contactRecrutingId = $this->upsertContact(
        $contactRecrutingCompany,
        $recrutingCompanyId,
        $loginid,
      );

      if ($resumeId > 0) {
        // Update
        $sql = "UPDATE resumes
                       SET position=:position,
                           link=:link,
                           comment=:comment,
                           companyId=:companyId,
                           parentCompanyId=:recrutingCompanyId,
                           contactCompanyId=:contactCompanyId,
                           contactParentCompanyId=:contactRecrutingId";
        if ($changeStatus) {
          $sql .= ', stateId=:newState';
        }
        $sql .= "
                     WHERE resumeId=:resumeId AND ref=:userid
                        AND ref IN (SELECT userid FROM users WHERE loginid=:owner)";
        if ($guardStatus !== null) {
          $sql .= ' AND COALESCE(stateId, 0)=:expectedState';
        }
        $st = $this->db->prepare($sql);
        $params = [
          'position' => $position,
          'link' => $link,
          'comment' => $comment,
          'companyId' => $companyId,
          'recrutingCompanyId' => $recrutingCompanyId,
          'contactCompanyId' => $contactCompanyId,
          'contactRecrutingId' => $contactRecrutingId,
          'resumeId' => $resumeId,
          'userid' => $userid,
          'owner' => $loginid,
        ];
        foreach ($params as $key => $value) {
          $st->bindValue(':' . $key, $value);
        }
        if ($guardStatus !== null) {
          $st->bindValue(':expectedState', $guardStatus, PDO::PARAM_INT);
        }
        if ($changeStatus) {
          $st->bindValue(':newState', $stateId, PDO::PARAM_INT);
        }
        $st->execute();
        if ($st->rowCount() === 0) {
          $check = $this->db->prepare(
            'SELECT r.stateId FROM resumes r JOIN users u ON u.userid=r.ref WHERE r.resumeId=:id AND u.loginid=:loginid' .
              ($this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : ''),
          );
          $check->execute(['id' => $resumeId, 'loginid' => $loginid]);
          $current = $check->fetch(PDO::FETCH_NUM);
          if ($current === false) {
            throw new \DomainException('backend.error.auth.noPermission');
          }
          if ($changeStatus || ($guardStatus !== null && (int) $current[0] !== $guardStatus)) {
            throw new \UnexpectedValueException('backend.error.conflict.statusChanged');
          }
        }
      } else {
        // Insert
        $sql = "INSERT INTO resumes (ref, position, stateId, link, comment, companyId, parentCompanyId, contactCompanyId, contactParentCompanyId, created)
                         VALUES (:userid, :position, :stateId, :link, :comment, :companyId, :recrutingCompanyId, :contactCompanyId, :contactRecrutingId, :created)";
        $st = $this->db->prepare($sql);
        $st->execute([
          'userid' => $userid,
          'position' => $position,
          'stateId' => $stateId,
          'link' => $link,
          'comment' => $comment,
          'companyId' => $companyId,
          'recrutingCompanyId' => $recrutingCompanyId,
          'contactCompanyId' => $contactCompanyId,
          'contactRecrutingId' => $contactRecrutingId,
          'created' => date('Y-m-d H:i:s'),
        ]);
        $resumeId = (int) $this->db->lastInsertId();
      }

      // History nur speichern, wenn stateId gesetzt
      if (($isNew && $stateId > 0) || $changeStatus) {
        $this->insertHistory($resumeId, $stateId, date('Y-m-d H:i:s'));
      }

      $resultStatus = $isNew || $changeStatus ? $stateId : $currentStatus;
      $this->db->commit();
      if ($changeStatus) {
        $this->audit->logRequest($request, (int) $loginid, 'status_change', [
          'resumeId' => $resumeId,
          'from' => $expectedState,
          'to' => $stateId,
        ]);
      }

      $response->getBody()->write(
        json_encode([
          'success' => true,
          'resumeId' => $resumeId,
          'stateId' => $resultStatus,
        ]),
      );
      return $response->withHeader('Content-Type', 'application/json');
    } catch (\DomainException $e) {
      $this->db->rollBack();
      return $this->statusError($response, 404, 'backend.error.notFound.applicationNotFound');
    } catch (\UnexpectedValueException $e) {
      $this->db->rollBack();
      return $this->statusConflict($response, $e);
    }
  }

  /**
   * Statuswechsel – History schreiben auch für stateId=0.
   * Eigentümerprüfung: resumes.ref (userid) gegen loginid->userid aus JWT.
   */
  public function changeResumeStatus(Request $request, Response $response): Response
  {
    try {
      return $this->applyResumeStatus($request, $response);
    } catch (PDOException $e) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      return $this->databaseError($response);
    }
  }

  private function applyResumeStatus(Request $request, Response $response): Response
  {
    if (!AuthService::expectedSessionMatches($request)) {
      return $this->statusError($response, 409, 'backend.error.conflict.sessionChanged');
    }
    $data = (array) $request->getParsedBody();
    $resumeId = isset($data['resumeId']) ? (int) $data['resumeId'] : null;
    $rawState = $data['stateId'] ?? null;
    $rawExpected = $data['expectedStateId'] ?? null;
    $date = $data['date'] ?? null;
    $parsedDate = is_string($date) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $date) : false;
    $dateErrors = \DateTimeImmutable::getLastErrors();
    $validDate =
      $parsedDate !== false &&
      $parsedDate->format('Y-m-d') === $date &&
      ($dateErrors === false ||
        ($dateErrors['warning_count'] === 0 && $dateErrors['error_count'] === 0));

    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->statusError($response, 401, 'backend.error.auth.unauthorized');
    }
    if (
      !$resumeId ||
      !$this->isStatusId($rawState) ||
      !$this->isStatusId($rawExpected) ||
      !$validDate
    ) {
      return $this->statusError($response, 400, 'backend.error.validation.missingData');
    }
    $stateId = (int) $rawState;
    $expectedState = (int) $rawExpected;
    if (!$this->stateExists($stateId)) {
      return $this->statusError($response, 400, 'backend.error.validation.invalidState');
    }

    $profiles = $this->profileIds((int) $loginid);
    if (!$profiles) {
      return $this->statusError($response, 401, 'backend.error.auth.unauthorized');
    }
    if (count($profiles) !== 1) {
      $response
        ->getBody()
        ->write(
          json_encode(['success' => false, 'error' => 'backend.error.conflict.ambiguousProfile']),
        );
      return $response->withStatus(409)->withHeader('Content-Type', 'application/json');
    }
    $st = $this->db->prepare(
      'SELECT r.ref, r.stateid, u.loginid FROM resumes r LEFT JOIN users u ON u.userid=r.ref WHERE r.resumeId = :id',
    );
    $st->execute(['id' => $resumeId]);
    $resume = $st->fetch(PDO::FETCH_ASSOC);
    if (!$resume) {
      return $this->statusError($response, 404, 'backend.error.notFound.applicationNotFound');
    }
    if ((int) $resume['loginid'] !== (int) $loginid) {
      return $this->statusError($response, 404, 'backend.error.notFound.applicationNotFound');
    }
    // SQLite liefert den Spaltennamen wie deklariert ('stateId'), MySQL wie
    // im SELECT geschrieben ('stateid') → Zugriff fallunabhängig auf beide.
    $currentStatus = (int) ($resume['stateid'] ?? ($resume['stateId'] ?? 0));
    try {
      $this->db->beginTransaction();
      $lockedStatus = $this->lockConsistentStatus($resumeId, (int) $loginid);
      if ($lockedStatus !== $expectedState || $lockedStatus !== $currentStatus) {
        throw new \UnexpectedValueException('backend.error.conflict.statusChanged');
      }
      if ($lockedStatus === (int) $stateId) {
        $this->db->rollBack();
        return $this->statusError($response, 400, 'backend.error.conflict.statusAlreadySet');
      }
      // Compare-and-swap prevents concurrent writers from recording stale transitions.
      // COALESCE preserves the legacy interpretation of a NULL status as zero.
      $upd = $this->db->prepare(
        'UPDATE resumes SET stateid = :sid WHERE resumeId = :id AND ref IN (SELECT userid FROM users WHERE loginid = :loginid) AND COALESCE(stateid, 0) = :previous',
      );
      $upd->bindValue(':sid', $stateId, PDO::PARAM_INT);
      $upd->bindValue(':id', $resumeId, PDO::PARAM_INT);
      $upd->bindValue(':loginid', $loginid, PDO::PARAM_INT);
      $upd->bindValue(':previous', $currentStatus, PDO::PARAM_INT);
      $upd->execute();
      if ($upd->rowCount() !== 1) {
        $this->db->rollBack();
        $response
          ->getBody()
          ->write(
            json_encode(['success' => false, 'error' => 'backend.error.conflict.statusChanged']),
          );
        return $response->withStatus(409)->withHeader('Content-Type', 'application/json');
      }

      $ins = $this->db->prepare(
        'INSERT INTO history (resumeid, stateid, date) VALUES (:rid,:sid,:dt)',
      );
      $ins->execute(['rid' => $resumeId, 'sid' => $stateId, 'dt' => $date]);
      $this->db->commit();
    } catch (\DomainException $e) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      return $this->statusError($response, 404, 'backend.error.notFound.applicationNotFound');
    } catch (\UnexpectedValueException $e) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      return $this->statusConflict($response, $e);
    } catch (\Throwable $e) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      return $this->databaseError($response);
    }

    // S-08: Statuswechsel protokollieren (nur allowlist-Keys, kein PII).
    $this->audit->logRequest($request, (int) $loginid, 'status_change', [
      'resumeId' => $resumeId,
      'from' => $currentStatus,
      'to' => (int) $stateId,
    ]);

    if (strtolower(trim($request->getHeaderLine('Accept'))) === 'text/plain') {
      $response->getBody()->write('backend.success.status.changed');
      return $response->withHeader('Content-Type', 'text/plain')->withHeader('Vary', 'Accept');
    }
    $response->getBody()->write(
      json_encode([
        'success' => true,
        'message' => 'backend.success.status.changed',
        'stateId' => $stateId,
      ]),
    );
    return $response->withHeader('Content-Type', 'application/json')->withHeader('Vary', 'Accept');
  }
}
