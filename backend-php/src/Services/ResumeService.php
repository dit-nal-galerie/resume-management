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

  /** Liefert ['userid'=>..., 'loginid'=>...] für gegebene userid ODER loginid */
  private function resolveUserIds(int $id): ?array
  {
    $st = $this->db->prepare(
      'SELECT userid, loginid FROM users WHERE userid=:id OR loginid=:id LIMIT 1',
    );
    $st->execute(['id' => $id]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    return $row ? ['userid' => (int) $row['userid'], 'loginid' => (int) $row['loginid']] : null;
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
      $sql = "UPDATE companies
                    SET name=:name, city=:city, street=:street, houseNumber=:houseNumber,
                        postalCode=:postalCode, isrecruter=:isrecruter
                    WHERE companyId=:companyId";
      $st = $this->db->prepare($sql);
      $st->execute(
        compact('name', 'city', 'street', 'houseNumber', 'postalCode', 'isrecruter', 'companyId'),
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
      $sql = "UPDATE contacts
                    SET anrede=:anrede, title=:title, vorname=:vorname, zusatzname=:zusatzname,
                        name=:name, email=:email, phone=:phone, mobile=:mobile,
                        company=:company, ref=:ref
                    WHERE contactid=:contactid";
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
    $st = $this->db->prepare('SELECT 1 FROM users WHERE loginid = :loginid LIMIT 1');
    $st->execute(['loginid' => $loginid]);
    if ($st->fetchColumn() === false) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    $sql = <<<'SQL'
    SELECT
        r.resumeId,
        r.ref,
        r.position,
        hs.stateId,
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
    INNER JOIN users owner ON owner.userid = r.ref
    LEFT JOIN (
        SELECT h1.resumeId, h1.stateId
        FROM history h1
        INNER JOIN (
            SELECT resumeId, MAX(historyid) AS maxHistoryId
            FROM history
            GROUP BY resumeId
        ) h2 ON h1.resumeId = h2.resumeId AND h1.historyid = h2.maxHistoryId
    ) hs ON r.resumeId = hs.resumeId
    LEFT JOIN states    s  ON hs.stateId = s.stateid
    LEFT JOIN companies c1 ON r.companyId              = c1.companyId AND c1.ref = owner.loginid
    LEFT JOIN companies c2 ON r.parentCompanyId        = c2.companyId AND c2.ref = owner.loginid
    LEFT JOIN contacts  cc ON r.contactCompanyId       = cc.contactid AND cc.ref = owner.loginid
    LEFT JOIN contacts  cp ON r.contactParentCompanyId = cp.contactid AND cp.ref = owner.loginid
    WHERE owner.loginid = :loginid
    SQL;

    $st = $this->db->prepare($sql);
    $st->execute(['loginid' => $loginid]);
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
    $sql = <<<'SQL'
    SELECT
        r.resumeId,
        r.ref,
        r.position,
        hs.stateId,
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
    LEFT JOIN states    s  ON hs.stateId = s.stateid
    LEFT JOIN companies c1 ON r.companyId = c1.companyId AND c1.ref = owner.loginid
    LEFT JOIN companies c2 ON r.parentCompanyId = c2.companyId AND c2.ref = owner.loginid
    LEFT JOIN contacts cc ON r.contactCompanyId = cc.contactid AND cc.ref = owner.loginid
    LEFT JOIN contacts cp ON r.contactParentCompanyId = cp.contactid AND cp.ref = owner.loginid
    WHERE r.resumeId = :resumeId
    LIMIT 1
    SQL;

    $st = $this->db->prepare($sql);
    $st->execute(['resumeId' => $resumeId, 'loginid' => $loginid]);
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
    $ids = $this->resolveUserIds((int) $loginid);
    if (!$ids) {
      $response->getBody()->write(
        json_encode([
          'success' => false,
          'error' => 'backend.error.auth.unauthorized',
        ]),
      );
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    $userid = $ids['userid']; // resumes.ref
    $loginid = $ids['loginid']; // companies.ref / contacts.ref

    $data = (array) $request->getParsedBody();

    $company = $data['company'] ?? null;
    $recrutingCompany = $data['recrutingCompany'] ?? null;
    $contactCompany = $data['contactCompany'] ?? null;
    $contactRecrutingCompany = $data['contactRecrutingCompany'] ?? null;

    $position = $data['position'] ?? null;
    $stateId = isset($data['stateId']) ? (int) $data['stateId'] : 0;
    $link = $data['link'] ?? null;
    $comment = $data['comment'] ?? null;

    $resumeId = isset($data['resumeId']) ? (int) $data['resumeId'] : 0;

    $this->db->beginTransaction();
    try {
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
                           stateId=:stateId,
                           link=:link,
                           comment=:comment,
                           companyId=:companyId,
                           parentCompanyId=:recrutingCompanyId,
                           contactCompanyId=:contactCompanyId,
                           contactParentCompanyId=:contactRecrutingId
                     WHERE resumeId=:resumeId AND ref=:userid";
        $st = $this->db->prepare($sql);
        $st->execute([
          'position' => $position,
          'stateId' => $stateId,
          'link' => $link,
          'comment' => $comment,
          'companyId' => $companyId,
          'recrutingCompanyId' => $recrutingCompanyId,
          'contactCompanyId' => $contactCompanyId,
          'contactRecrutingId' => $contactRecrutingId,
          'resumeId' => $resumeId,
          'userid' => $userid,
        ]);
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
      if ($stateId > 0) {
        $this->insertHistory($resumeId, $stateId, date('Y-m-d H:i:s'));
      }

      $this->db->commit();

      $response->getBody()->write(
        json_encode([
          'success' => true,
          'resumeId' => $resumeId,
        ]),
      );
      return $response->withHeader('Content-Type', 'application/json');
    } catch (PDOException $e) {
      $this->db->rollBack();
      $response->getBody()->write(
        json_encode([
          'success' => false,
          'error' => $e->getMessage(),
        ]),
      );
      return $response->withStatus(500)->withHeader('Content-Type', 'application/json');
    }
  }

  /**
   * Statuswechsel – History schreiben auch für stateId=0.
   * Eigentümerprüfung: resumes.ref (userid) gegen loginid->userid aus JWT.
   */
  public function changeResumeStatus(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->statusError($response, 401, 'backend.error.auth.unauthorized');
    }
    $data = (array) $request->getParsedBody();
    $resumeId = $data['resumeId'] ?? null;
    $stateId = $data['stateId'] ?? null;
    $date = $data['date'] ?? null;
    $expected = $data['expectedStateId'] ?? null;
    $parsedDate = is_string($date) ? \DateTimeImmutable::createFromFormat('!Y-m-d', $date) : false;
    if (
      !is_scalar($resumeId) ||
      !preg_match('/^[1-9][0-9]*$/D', (string) $resumeId) ||
      !is_scalar($stateId) ||
      !preg_match('/^(0|[1-9][0-9]*)$/D', (string) $stateId) ||
      !is_scalar($expected) ||
      !preg_match('/^(0|[1-9][0-9]*)$/D', (string) $expected) ||
      !$parsedDate ||
      $parsedDate->format('Y-m-d') !== $date
    ) {
      return $this->statusError($response, 400, 'backend.error.validation.missingData');
    }
    $userid = WorkflowOwner::resolve($this->db, (int) $loginid);
    if ($userid === false) {
      return $this->statusError($response, 409, 'backend.error.conflict.ambiguousProfile');
    }
    if ($userid === null) {
      return $this->statusError($response, 401, 'backend.error.auth.unauthorized');
    }
    try {
      $this->db->beginTransaction();
      $lock = $this->db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' FOR UPDATE' : '';
      $st = $this->db->prepare(
        'SELECT stateid AS current_state FROM resumes WHERE resumeId = :id AND ref = :ref' . $lock,
      );
      $st->execute(['id' => $resumeId, 'ref' => $userid]);
      $resume = $st->fetch(PDO::FETCH_ASSOC);
      if (!$resume) {
        $this->db->rollBack();
        return $this->statusError($response, 404, 'backend.error.notFound.applicationNotFound');
      }
      $state = $this->db->prepare('SELECT stateid FROM states WHERE stateid = :id');
      $state->execute(['id' => $stateId]);
      if ($state->fetchColumn() === false) {
        $this->db->rollBack();
        return $this->statusError($response, 400, 'backend.error.validation.missingData');
      }
      $currentStatus = (int) $resume['current_state'];
      $latest = $this->db->prepare(
        'SELECT stateid FROM history WHERE resumeid = :id ORDER BY historyid DESC LIMIT 1' . $lock,
      );
      $latest->execute(['id' => $resumeId]);
      $latestState = $latest->fetchColumn();
      if (
        (int) $expected !== $currentStatus ||
        ($latestState === false ? 0 : (int) $latestState) !== $currentStatus
      ) {
        $this->db->rollBack();
        return $this->statusError($response, 409, 'backend.error.conflict.statusChanged');
      }
      if ($currentStatus === (int) $stateId) {
        $this->db->rollBack();
        return $this->statusError($response, 400, 'backend.error.conflict.statusAlreadySet');
      }
      $upd = $this->db->prepare(
        'UPDATE resumes SET stateid = :sid WHERE resumeId = :id AND ref = :ref',
      );
      $upd->execute(['sid' => $stateId, 'id' => $resumeId, 'ref' => $userid]);
      $this->insertHistory((int) $resumeId, (int) $stateId, $date);
      $this->db->commit();
    } catch (\Throwable $e) {
      if ($this->db->inTransaction()) {
        $this->db->rollBack();
      }
      return $this->statusError($response, 500, 'backend.error.server.historyAddError');
    }
    $this->audit->logRequest($request, (int) $loginid, 'status_change', [
      'resumeId' => (int) $resumeId,
      'from' => $currentStatus,
      'to' => (int) $stateId,
    ]);
    $response
      ->getBody()
      ->write(json_encode(['success' => true, 'message' => 'backend.success.status.changed']));
    return $response->withHeader('Content-Type', 'application/json');
  }

  private function statusError(Response $response, int $status, string $key): Response
  {
    $response->getBody()->write(json_encode(['success' => false, 'error' => $key]));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
