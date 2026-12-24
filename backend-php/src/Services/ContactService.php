<?php
namespace App\Services;

use PDO;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\ResponseInterface as Response;

class ContactService
{
  public function __construct(private PDO $db)
  {
    $this->db->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
  }

  private function resolveLoginId(int $loginid): ?int
  {
    $st = $this->db->prepare('SELECT loginid FROM users WHERE loginid=:loginid LIMIT 1');
    $st->execute(['loginid' => $loginid]);
    $value = $st->fetchColumn();
    return $value === false ? null : (int) $value;
  }

  /**
   * GET /getContacts?companyId=...&q=...
   * Filtert standardmäßig auf ref = loginid aus JWT.
   * PK in DB: contacts.contactid
   */
  public function getContacts(Request $request, Response $response): Response
  {
    $loginid = \App\Services\AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    $loginid = $this->resolveLoginId((int) $loginid);
    if ($loginid === null) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }

    $params = $request->getQueryParams();
    $companyId = isset($params['companyId']) ? (int) $params['companyId'] : null;
    $q = isset($params['q']) ? trim((string) $params['q']) : '';

    $where = ['c.ref = :ref'];
    $bind = ['ref' => $loginid];

    if ($companyId) {
      $where[] = 'c.company = :companyId';
      $bind['companyId'] = $companyId;
    }
    if ($q !== '') {
      // Suche über Name/Email/Phone
      $where[] = '(c.name LIKE :q OR c.email LIKE :q OR c.phone LIKE :q OR c.vorname LIKE :q)';
      $bind['q'] = '%' . $q . '%';
    }

    $sql =
      "SELECT 
                    c.contactid, c.anrede, c.title, c.vorname, c.zusatzname,
                    c.name, c.email, c.phone, c.mobile, c.company, c.ref
                FROM contacts c
                " .
      (count($where) ? 'WHERE ' . implode(' AND ', $where) : '') .
      "
                ORDER BY c.contactid DESC";

    $st = $this->db->prepare($sql);
    $st->execute($bind);
    $rows = $st->fetchAll(PDO::FETCH_ASSOC);

    $response->getBody()->write(json_encode($rows));
    return $response->withHeader('Content-Type', 'application/json');
  }

  /**
   * POST /addContact|/contact|/createOrUpdateContact
   * Legt einen Kontakt an (contactid = 0/fehlt) oder aktualisiert ihn.
   * ref = loginid aus JWT (über users aufgelöst).
   */
  public function createOrUpdateContact(Request $request, Response $response): Response
  {
    $loginid = \App\Services\AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }
    $ref = $this->resolveLoginId((int) $loginid);
    if ($ref === null) {
      $response
        ->getBody()
        ->write(json_encode(['success' => false, 'error' => 'backend.error.auth.unauthorized']));
      return $response->withStatus(401)->withHeader('Content-Type', 'application/json');
    }

    $data = (array) $request->getParsedBody();
    $contactid = isset($data['contactid']) ? (int) $data['contactid'] : 0;
    $vorname = $data['vorname'] ?? null;
    $name = $data['name'] ?? null;
    $email = $data['email'] ?? null;
    $company = isset($data['company']) ? (int) $data['company'] : 0;

    if (!$vorname || !$name || !$email || !isset($data['anrede']) || !$company) {
      $response
        ->getBody()
        ->write(
          json_encode(['success' => false, 'error' => 'backend.error.validation.missingFields']),
        );
      return $response->withStatus(400)->withHeader('Content-Type', 'application/json');
    }

    $companyCheck = $this->db->prepare(
      'SELECT 1 FROM companies WHERE companyId=:company AND ref=:owner',
    );
    $companyCheck->execute(['company' => $company, 'owner' => $ref]);
    if (!$companyCheck->fetchColumn()) {
      $response
        ->getBody()
        ->write(
          json_encode(['success' => false, 'error' => 'backend.error.notFound.companyNotFound']),
        );
      return $response->withStatus(404)->withHeader('Content-Type', 'application/json');
    }

    $fields = [
      'vorname' => $vorname,
      'name' => $name,
      'email' => $email,
      'anrede' => (int) $data['anrede'],
      'title' => $data['title'] ?? null,
      'zusatzname' => $data['zusatzname'] ?? null,
      'phone' => $data['phone'] ?? null,
      'mobile' => $data['mobile'] ?? null,
      'company' => $company,
      'ref' => $ref,
    ];

    if ($contactid > 0) {
      $st = $this->db->prepare(
        'UPDATE contacts
            SET vorname=:vorname, name=:name, email=:email, anrede=:anrede,
                title=:title, zusatzname=:zusatzname, phone=:phone, mobile=:mobile,
                company=:company, ref=:ref
          WHERE contactid=:contactid AND ref=:owner',
      );
      $fields['contactid'] = $contactid;
      $fields['owner'] = $ref;
      $st->execute($fields);

      // MySQL reports zero affected rows for an unchanged, but valid, update.
      if ($st->rowCount() === 0) {
        $check = $this->db->prepare(
          'SELECT 1 FROM contacts WHERE contactid=:contactid AND ref=:owner',
        );
        $check->execute(['contactid' => $contactid, 'owner' => $ref]);
        if (!$check->fetchColumn()) {
          $response->getBody()->write(
            json_encode([
              'success' => false,
              'error' => 'backend.error.notFound.contactNotFound',
            ]),
          );
          return $response->withStatus(404)->withHeader('Content-Type', 'application/json');
        }
      }

      $response->getBody()->write(
        json_encode([
          'success' => true,
          'message' => 'backend.success.contact.updated',
          'contactid' => $contactid,
        ]),
      );
      return $response->withStatus(200)->withHeader('Content-Type', 'application/json');
    }

    $st = $this->db->prepare(
      'INSERT INTO contacts (vorname, name, email, anrede, title, zusatzname, phone, mobile, company, ref)
       VALUES (:vorname, :name, :email, :anrede, :title, :zusatzname, :phone, :mobile, :company, :ref)',
    );
    $st->execute($fields);
    $contactid = (int) $this->db->lastInsertId();

    $response->getBody()->write(
      json_encode([
        'success' => true,
        'message' => 'backend.success.contact.added',
        'contactid' => $contactid,
      ]),
    );
    return $response->withStatus(201)->withHeader('Content-Type', 'application/json');
  }
}
