// src/utils/validation.ts
// Formular-Validierung ohne React-Abhaengigkeit (SRP: ein Ort fuer
// gemeinsame Pruefregeln).
//
// H-25 (Sonar ts:S8786): Die fruehere Pruefung /\S+@\S+\.\S+/ besitzt
// verschachtelte Quantifier (\S+ ... \S+) und kann bei langen Eingaben
// super-linear backtrackingen. isEmailLike() liefert exakt dasselbe Ergebnis,
// arbeitet aber ohne Regex-Backtracking (lineare Suche nach "@" und nach dem
// "." innerhalb des jeweiligen nicht-leerzeichen-Blocks). Die Aequivalenz ist
// in utils/__tests__/validation.test.ts gegen die alte Regex abgesichert.

const isSpace = (char: string): boolean => /\s/.test(char);

export const isEmailLike = (value: string): boolean => {
  let at = value.indexOf('@');

  while (at !== -1) {
    // Vor "@" braucht es mindestens ein nicht-leerzeichen-Zeichen (entspricht \S+).
    if (at > 0 && !isSpace(value[at - 1])) {
      let end = at + 1;

      while (end < value.length && !isSpace(value[end])) {
        end += 1;
      }

      // Block hinter "@": zusammenhaengend, mind. 3 Zeichen und ein "." der
      // nicht am Anfang (Zeichen links davon) und nicht am Ende (Zeichen
      // rechts davon) steht - entspricht \S+\.\S+.
      const block = value.slice(at + 1, end);
      const dot = block.indexOf('.', 1);

      if (block.length >= 3 && dot !== -1 && dot < block.length - 1) {
        return true;
      }
    }

    at = value.indexOf('@', at + 1);
  }

  return false;
};
