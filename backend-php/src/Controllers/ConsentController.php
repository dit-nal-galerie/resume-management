<?php
namespace App\Controllers;

use Psr\Http\Message\ResponseInterface as Response;
use Psr\Http\Message\ServerRequestInterface as Request;
use App\Config\DB;
use App\Services\ConsentService;

class ConsentController
{
  private $service;

  public function __construct()
  {
    $db = DB::connect();
    $this->service = new ConsentService($db);
  }

  public function getConsent(Request $request, Response $response): Response
  {
    return $this->service->getConsent($request, $response);
  }

  public function saveConsent(Request $request, Response $response): Response
  {
    return $this->service->saveConsent($request, $response);
  }

  public function withdrawConsent(Request $request, Response $response): Response
  {
    return $this->service->withdrawConsent($request, $response);
  }
}
