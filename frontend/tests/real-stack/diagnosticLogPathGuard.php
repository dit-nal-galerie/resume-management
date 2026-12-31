<?php
declare(strict_types=1);

function realStackDiagnosticLogIsAllowed(?string $diagnosticLog, string|false $tempDirectory): bool
{
  if (!is_string($diagnosticLog) || $diagnosticLog === '' || !is_string($tempDirectory)) {
    return false;
  }

  $diagnosticDirectory = realpath(dirname($diagnosticLog));
  $diagnosticFile = realpath($diagnosticLog);
  return is_string($diagnosticDirectory) &&
    is_string($diagnosticFile) &&
    basename($diagnosticDirectory) !== '' &&
    str_starts_with(basename($diagnosticDirectory), 'opencode-real-stack-') &&
    dirname($diagnosticDirectory) === $tempDirectory &&
    basename($diagnosticLog) === 'diagnostic.log' &&
    $diagnosticFile === $diagnosticDirectory . DIRECTORY_SEPARATOR . 'diagnostic.log' &&
    is_file($diagnosticFile);
}
