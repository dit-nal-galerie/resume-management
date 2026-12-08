<?php

declare(strict_types=1);

use App\Services\ValidationService;
use PHPUnit\Framework\TestCase;

/**
 * S-06: ValidationService ist rein und ohne Seiteneffekte –
 * nur Prüfen, nichts schreiben/verwerfen/ändern.
 */
class ValidationServiceTest extends TestCase
{
  /* ---------------------------------------------------------------- requireFields */

  public function testRequireFieldsAcceptsAllPresentFields(): void
  {
    $this->assertTrue(ValidationService::requireFields(['a' => 'x', 'b' => 1], ['a', 'b']));
  }

  public function testRequireFieldsRejectsMissingField(): void
  {
    $this->assertFalse(ValidationService::requireFields(['a' => 'x'], ['a', 'b']));
  }

  public function testRequireFieldsRejectsEmptyString(): void
  {
    $this->assertFalse(ValidationService::requireFields(['a' => ''], ['a']));
  }

  public function testRequireFieldsRejectsNull(): void
  {
    $this->assertFalse(ValidationService::requireFields(['a' => null], ['a']));
  }

  public function testRequireFieldsRejectsMissingKeyEntirely(): void
  {
    $this->assertFalse(ValidationService::requireFields([], ['loginname']));
  }

  /* ------------------------------------------------------- isNonEmptyString */

  public function testIsNonEmptyStringAcceptsText(): void
  {
    $this->assertTrue(ValidationService::isNonEmptyString('demo'));
    $this->assertTrue(ValidationService::isNonEmptyString('  x  '));
  }

  public function testIsNonEmptyStringRejectsBlankAndNonStrings(): void
  {
    $this->assertFalse(ValidationService::isNonEmptyString(''));
    $this->assertFalse(ValidationService::isNonEmptyString('   '));
    $this->assertFalse(ValidationService::isNonEmptyString(null));
    $this->assertFalse(ValidationService::isNonEmptyString(123));
    $this->assertFalse(ValidationService::isNonEmptyString(['a']));
  }

  /* ------------------------------------------------------- isPositiveInt */

  public function testIsPositiveIntAcceptsPositiveIntegers(): void
  {
    $this->assertTrue(ValidationService::isPositiveInt(1));
    $this->assertTrue(ValidationService::isPositiveInt(42));
  }

  public function testIsPositiveIntRejectsZeroNegativeAndNonInts(): void
  {
    $this->assertFalse(ValidationService::isPositiveInt(0));
    $this->assertFalse(ValidationService::isPositiveInt(-1));
    $this->assertFalse(ValidationService::isPositiveInt('1'));
    $this->assertFalse(ValidationService::isPositiveInt(1.5));
    $this->assertFalse(ValidationService::isPositiveInt(null));
  }

  /* ------------------------------------------------------------ maxLength */

  public function testMaxLengthAcceptsWithinLimit(): void
  {
    $this->assertTrue(ValidationService::maxLength('abc', 3));
    $this->assertTrue(ValidationService::maxLength('', 5));
  }

  public function testMaxLengthRejectsOverLimit(): void
  {
    $this->assertFalse(ValidationService::maxLength('abcd', 3));
    // Mehrbyte-Zeichen zählen als ein Zeichen (mb_strlen).
    $this->assertFalse(ValidationService::maxLength('äöüäöü', 5));
    $this->assertTrue(ValidationService::maxLength('äöü', 3));
  }

  /* --------------------------------------------------------- Nebenwirkungen */

  public function testValidationDoesNotMutateInput(): void
  {
    $data = ['loginname' => 'demo', 'password' => ''];

    ValidationService::requireFields($data, ['loginname']);
    ValidationService::isNonEmptyString($data['password']);

    $this->assertSame(['loginname' => 'demo', 'password' => ''], $data);
  }
}
