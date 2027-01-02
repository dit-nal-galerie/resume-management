<?php

use Slim\App;
use Psr\Http\Message\ServerRequestInterface as Request;
use Psr\Http\Message\ResponseInterface as Response;

use App\Controllers\UserController;
use App\Controllers\ResumeController;
use App\Controllers\PasswordResetController;
use App\Controllers\CompanyController;
use App\Controllers\ContactController;
use App\Controllers\HistoryController;
use App\Controllers\ConsentController;
use App\Controllers\PhotoController;
use App\Controllers\BiographyController;
use App\Controllers\SkillController;
use App\Controllers\SkillListController;
use App\Controllers\ProfileKeywordController;
use App\Controllers\AiController;
use App\Controllers\CareerEntryFileController;
use App\Config\ConfigLoader;
use App\Config\DB;
use App\Middleware\ExpectedLoginIdMiddleware;

return function (App $app) {
  //
  // 0. Health-Check (Render / Load Balancer, healthCheckPath)
  //    Absichtlich ohne DB-Zugriff: schnell und stabil.
  //
  $app->get('/health', function (Request $request, Response $response): Response {
    $response->getBody()->write(json_encode(['status' => 'ok']));
    return $response->withHeader('Content-Type', 'application/json');
  });
  $app->post('/ai/complete', [AiController::class, 'complete']);
  $app->get('/ai/health', [AiController::class, 'health']);

  //
  // 1. User / Auth
  //
  $app->post('/createOrUpdateUser', [UserController::class, 'createOrUpdateUser']);
  $app->post('/login', [UserController::class, 'login']);
  $app->post('/logout', [UserController::class, 'logout']);
  $app->get('/me', [UserController::class, 'getUserProfile']);
  $app->get('/me/titles', [UserController::class, 'getTitles']);
  $app->get('/titles', [UserController::class, 'getTitles']);
  $app->post('/me/generate-keywords', [ProfileKeywordController::class, 'generate']);
  $app->put('/me/keywords', [ProfileKeywordController::class, 'save']);
  $app->get('/meanrede', [UserController::class, 'getUserAnredeAndName']);
  $app->get('/getAnrede', [UserController::class, 'getAnrede']);
  $app->post('/changeAccessData', [UserController::class, 'changeAccessData']);
  $app->post('/me/photo', [PhotoController::class, 'upload']);
  $app->get('/me/photo', [PhotoController::class, 'get']);
  $app->delete('/me/photo', [PhotoController::class, 'delete']);
  $app->get('/me/skills', [SkillController::class, 'list'])->add(new ExpectedLoginIdMiddleware());
  $app
    ->post('/me/skills', [SkillController::class, 'create'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->delete('/me/skills/{id}', [SkillController::class, 'delete'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->get('/me/skill-lists', [SkillListController::class, 'lists'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->get('/me/skill-level-preferences', [SkillListController::class, 'levelPreferences'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->put('/me/skill-level-preferences', [SkillListController::class, 'updateLevelPreference'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->post('/me/skill-lists', [SkillListController::class, 'createList'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->put('/me/skill-lists/{id}', [SkillListController::class, 'updateList'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->delete('/me/skill-lists/{id}', [SkillListController::class, 'deleteList'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->get('/me/skill-lists/{listId}/items', [SkillListController::class, 'items'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->post('/me/skill-lists/{listId}/items', [SkillListController::class, 'addItems'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->post('/me/skill-lists/{listId}/items/batch', [SkillListController::class, 'addItems'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->put('/me/skill-items/{id}', [SkillListController::class, 'updateItem'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->delete('/me/skill-items/{id}', [SkillListController::class, 'deleteItem'])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->map(['GET', 'POST'], '/me/{type:education|experience}', [
      BiographyController::class,
      'handle',
    ])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->map(['GET', 'PUT', 'DELETE'], '/me/{type:education|experience}/{id}', [
      BiographyController::class,
      'handle',
    ])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->map(['GET', 'POST', 'PUT'], '/me/{type:education|experience}/{id}/files', [
      CareerEntryFileController::class,
      'handle',
    ])
    ->add(new ExpectedLoginIdMiddleware());
  $app
    ->map(['GET', 'DELETE'], '/me/{type:education|experience}/{id}/files/{fileId}', [
      CareerEntryFileController::class,
      'handle',
    ])
    ->add(new ExpectedLoginIdMiddleware());

  //
  // 2. Resume
  //
  $app->get('/getResumesWithUsers', [ResumeController::class, 'getResumesWithUsers']);
  $app->get('/resumes', [ResumeController::class, 'getResumesWithUsers']); // Alias
  $app->post('/updateOrCreateResume', [ResumeController::class, 'updateOrCreateResume']);
  $app->post('/resume', [ResumeController::class, 'updateOrCreateResume']); // Alias
  $app->get('/getResumeById/{resumeId}', [ResumeController::class, 'getResumeById']);
  $app->get('/resume/{resumeId}', [ResumeController::class, 'getResumeById']);
  $app->post('/changeResumeStatus', [ResumeController::class, 'changeResumeStatus']);

  //
  // 3. Company
  //
  $app->post('/addCompany', [CompanyController::class, 'addCompany']);
  $app->post('/company', [CompanyController::class, 'addCompany']); // Alias
  $app->get('/companies', [CompanyController::class, 'getCompanies']);

  //
  // 4. Contact
  //
  $app->post('/addContact', [ContactController::class, 'createOrUpdateContact']);
  $app->post('/contact', [ContactController::class, 'createOrUpdateContact']); // Alias
  $app->post('/createOrUpdateContact', [ContactController::class, 'createOrUpdateContact']); // Alias (Frontend)
  $app->get('/contacts', [ContactController::class, 'getContacts']);

  //
  // 5. History
  //
  $app->post('/addHistory', [HistoryController::class, 'addHistory']);
  $app->post('/history', [HistoryController::class, 'addHistory']); // Alias
  $app->get('/getHistoryByResumeId', [HistoryController::class, 'getHistoryByResume']);
  $app->post('/getHistoryByResumeId', [HistoryController::class, 'getHistoryByResume']);
  $app->get('/history/{resumeId}', [HistoryController::class, 'getHistoryByResume']); // Alias
  $app->get('/resume/{resumeId}/history', [HistoryController::class, 'getHistoryByResume']);

  //
  // 6. Password Reset
  //
  $app->post('/request-password-reset', [PasswordResetController::class, 'sendResetEmail']);
  $app->get('/validate-token', [PasswordResetController::class, 'checkPasswordResetToken']);
  $app->post('/reset-password', [PasswordResetController::class, 'resetPassword']);
  $app->post('/password-reset', [PasswordResetController::class, 'sendResetEmail']); // Alias
  $app->post('/password-reset/{token}', [PasswordResetController::class, 'resetPassword']); // Alias

  //
  // 7. States (z.B. Status im Resume)
  //
  $app->get('/getStates', [ResumeController::class, 'getStates']);
  $app->get('/states', [ResumeController::class, 'getStates']); // Alias

  //
  // 8. Consent / Einwilligung (S-03, ADR-10)
  //
  $app->get('/me/consent', [ConsentController::class, 'getConsent']);
  $app->post('/me/consent', [ConsentController::class, 'saveConsent']);
  $app->post('/me/consent/withdraw', [ConsentController::class, 'withdrawConsent']);

  //
  // 9. DB-Check (Diagnose)
  //
  $app->map(['GET', 'POST'], '/db-check', function (
    Request $request,
    Response $response,
  ): Response {
    $env = getenv('APP_ENV') ?: 'dev';
    $cfg = ConfigLoader::load($env);
    try {
      DB::connect();
      $data = [
        'success' => true,
        'message' => 'Connected to DB',
        'db_host' => $cfg['DB_HOST'],
        'db_port' => $cfg['DB_PORT'],
        'db_name' => $cfg['DB_NAME'],
      ];
    } catch (\Exception $e) {
      $data = [
        'success' => false,
        'error' => $e->getMessage(),
        'db_host' => $cfg['DB_HOST'],
        'db_port' => $cfg['DB_PORT'],
        'db_name' => $cfg['DB_NAME'],
        'modus' => $env,
      ];
    }
    $response->getBody()->write(json_encode($data));
    return $response->withHeader('Content-Type', 'application/json');
  });
};
