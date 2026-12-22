<?php
namespace App\Services;

use PDO;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\ResponseInterface as Response;

class HistoryService
{
  public function __construct(private PDO $db) {}

  public function addHistory(Request $request, Response $response): Response
  {
    $data = (array) $request->getParsedBody();
    $request = $request->withParsedBody([
      'resumeId' => $data['resume_id'] ?? null,
      'stateId' => $data['description'] ?? null,
      'date' => $data['date'] ?? date('Y-m-d'),
      'expectedStateId' => $data['expectedStateId'] ?? null,
    ]);
    $service = new ResumeService($this->db);
    $result = $service->changeResumeStatus($request, $response);
    return $result->getStatusCode() === 200 ? $result->withStatus(201) : $result;
  }

  public function getHistoryByResume(
    Request $request,
    Response $response,
    array $args = [],
  ): Response {
    $loginid = AuthService::getUserIdFromToken($request);
    if ($loginid === null) {
      return $this->error($response, 401, 'backend.error.auth.unauthorized');
    }
    $params = $request->getQueryParams();
    $body = (array) $request->getParsedBody();
    $id = $args['resumeId'] ?? ($params['resumeId'] ?? ($body['resumeId'] ?? null));
    if (!is_scalar($id) || !preg_match('/^[1-9][0-9]*$/D', (string) $id)) {
      return $this->error($response, 400, 'backend.error.validation.missingFields');
    }
    $userid = WorkflowOwner::resolve($this->db, (int) $loginid);
    if ($userid === false) {
      return $this->error($response, 409, 'backend.error.conflict.ambiguousProfile');
    }
    if ($userid === null) {
      return $this->error($response, 401, 'backend.error.auth.unauthorized');
    }
    $owned = $this->db->prepare('SELECT resumeId FROM resumes WHERE resumeId = :id AND ref = :ref');
    $owned->execute(['id' => $id, 'ref' => $userid]);
    if ($owned->fetchColumn() === false) {
      return $this->error($response, 404, 'backend.error.notFound.applicationNotFound');
    }
    $stmt = $this->db->prepare(
      'SELECT h.date AS date, s.text AS status FROM history h JOIN states s ON h.stateid = s.stateid WHERE h.resumeid = :id ORDER BY h.date ASC, h.historyid ASC',
    );
    $stmt->execute(['id' => $id]);
    $response->getBody()->write(json_encode($stmt->fetchAll(PDO::FETCH_ASSOC)));
    return $response->withHeader('Content-Type', 'application/json');
  }

  private function error(Response $response, int $status, string $key): Response
  {
    $response->getBody()->write(json_encode(['success' => false, 'error' => $key]));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
