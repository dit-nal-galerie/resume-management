<?php
namespace App\Controllers;

use App\Config\DB;
use App\Services\AuthService;
use App\Services\CareerEntryFileService;
use App\Services\FileStorageService;
use App\Services\UploadException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

/** Thin HTTP adapter for owned education/experience attachments. */
class CareerEntryFileController
{
  public function __construct(private ?CareerEntryFileService $service = null)
  {
    $this->service ??= new CareerEntryFileService(DB::connect(), new FileStorageService());
  }

  public function handle(Request $request, Response $response, array $args): Response
  {
    $uid = AuthService::getUserIdFromToken($request);
    if (!$uid) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    if (!AuthService::expectedSessionMatches($request)) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.conflict.sessionChanged'],
        409,
      );
    }
    $type = $args['type'];
    $entry = (int) $args['id'];
    $fileId = isset($args['fileId']) ? (int) $args['fileId'] : null;
    try {
      if ($request->getMethod() === 'GET' && $fileId === null) {
        return $this->json($response, [
          'success' => true,
          'files' => $this->service->list($type, (int) $uid, $entry),
        ]);
      }
      if ($request->getMethod() === 'POST') {
        $file = $request->getUploadedFiles()['file'] ?? null;
        if (!$file || $file->getError() !== UPLOAD_ERR_OK) {
          $error =
            $file && in_array($file->getError(), [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)
              ? 'backend.error.validation.fileTooLarge'
              : 'backend.error.validation.missingFields';
          return $this->json(
            $response,
            ['success' => false, 'error' => $error],
            $error === 'backend.error.validation.fileTooLarge' ? 413 : 400,
          );
        }
        $result = $this->service->add(
          $type,
          (int) $uid,
          $entry,
          $file->getClientFilename() ?? '',
          $file->getClientMediaType() ?? '',
          (string) $file->getStream(),
        );
        return $this->json($response, ['success' => true, 'file' => $result], 201);
      }
      if ($request->getMethod() === 'PUT') {
        $body = $request->getParsedBody();
        if (!is_array($body) || !isset($body['files']) || !is_array($body['files'])) {
          return $this->json(
            $response,
            ['success' => false, 'error' => 'backend.error.validation.invalidCareerFiles'],
            400,
          );
        }
        if (!$this->service->reorder($type, (int) $uid, $entry, $body['files'])) {
          return $this->json(
            $response,
            ['success' => false, 'error' => 'backend.error.validation.invalidCareerFiles'],
            400,
          );
        }
        return $this->json($response, ['success' => true]);
      }
      if ($request->getMethod() === 'DELETE') {
        $body = $request->getParsedBody();
        $snapshot = null;
        if (is_array($body) && array_key_exists('files', $body)) {
          if (!is_array($body['files'])) {
            return $this->json(
              $response,
              ['success' => false, 'error' => 'backend.error.validation.invalidCareerFiles'],
              400,
            );
          }
          $snapshot = $body['files'];
        }
        return $this->service->delete($type, (int) $uid, $entry, $fileId ?? 0, $snapshot)
          ? $this->json($response, ['success' => true])
          : $this->json(
            $response,
            ['success' => false, 'error' => 'backend.error.notFound.careerFileNotFound'],
            404,
          );
      }
      $file = $this->service->get($type, (int) $uid, $entry, $fileId ?? 0);
      if (!$file) {
        return $this->json(
          $response,
          ['success' => false, 'error' => 'backend.error.notFound.careerFileNotFound'],
          404,
        );
      }
      $response->getBody()->write($file['content']);
      $displayName = $file['name'];
      $fallback = preg_replace('/[^A-Za-z0-9._-]/', '_', $displayName) ?: 'download';
      return $response
        ->withHeader('Content-Type', $file['mime'])
        ->withHeader('X-Content-Type-Options', 'nosniff')
        ->withHeader(
          'Content-Disposition',
          'attachment; filename="' .
            $fallback .
            '"; filename*=UTF-8\'\'' .
            rawurlencode($displayName),
        )
        ->withHeader('Cache-Control', 'private, no-store');
    } catch (UploadException $e) {
      return $this->json(
        $response,
        ['success' => false, 'error' => $e->getMessage()],
        str_contains($e->getMessage(), 'quotaExceeded') ||
        str_contains($e->getMessage(), 'fileTooLarge')
          ? 413
          : 400,
      );
    } catch (\OutOfBoundsException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.notFound.careerEntryNotFound'],
        404,
      );
    } catch (\DomainException $e) {
      return $this->json($response, ['success' => false, 'error' => $e->getMessage()], 409);
    } catch (\InvalidArgumentException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.validation.invalidCareerFiles'],
        400,
      );
    }
  }

  private function json(Response $r, array $data, int $status = 200): Response
  {
    $r->getBody()->write(json_encode($data));
    return $r
      ->withStatus($status)
      ->withHeader('Content-Type', 'application/json')
      ->withHeader('Cache-Control', 'private, no-store');
  }
}
