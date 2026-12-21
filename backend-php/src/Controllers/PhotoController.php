<?php
namespace App\Controllers;

use App\Config\DB;
use App\Services\AuthService;
use App\Services\FileStorageService;
use App\Services\PhotoService;
use App\Services\UploadException;
use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;

class PhotoController
{
  private PhotoService $photos;

  public function __construct(?PhotoService $photos = null)
  {
    $this->photos = $photos ?? new PhotoService(DB::connect(), new FileStorageService());
  }

  public function upload(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if (!$loginid) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    $uploads = $request->getUploadedFiles();
    $file = $uploads['photo'] ?? ($uploads['file'] ?? null);
    if (!$file || $file->getError() !== UPLOAD_ERR_OK) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.validation.missingFields'],
        400,
      );
    }
    try {
      $this->photos->save(
        (int) $loginid,
        $file->getClientFilename() ?? '',
        $file->getClientMediaType() ?? '',
        (string) $file->getStream(),
      );
      return $this->json($response, ['success' => true]);
    } catch (UploadException $e) {
      $status = in_array(
        $e->getMessage(),
        ['backend.error.validation.quotaExceeded', 'backend.error.validation.fileTooLarge'],
        true,
      )
        ? 413
        : 400;
      return $this->json($response, ['success' => false, 'error' => $e->getMessage()], $status);
    } catch (\OutOfBoundsException) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.notFound.userNotFound'],
        404,
      );
    }
  }

  public function get(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if (!$loginid) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    $photo = $this->photos->get((int) $loginid);
    if (!$photo) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.notFound.photoNotFound'],
        404,
      );
    }
    $response->getBody()->write($photo['content']);
    return $response
      ->withHeader('Content-Type', $photo['mime'])
      ->withHeader('Cache-Control', 'private, no-store');
  }

  public function delete(Request $request, Response $response): Response
  {
    $loginid = AuthService::getUserIdFromToken($request);
    if (!$loginid) {
      return $this->json(
        $response,
        ['success' => false, 'error' => 'backend.error.auth.unauthorized'],
        401,
      );
    }
    $this->photos->delete((int) $loginid);
    return $this->json($response, ['success' => true]);
  }

  private function json(Response $response, array $data, int $status = 200): Response
  {
    $response->getBody()->write(json_encode($data));
    return $response->withStatus($status)->withHeader('Content-Type', 'application/json');
  }
}
