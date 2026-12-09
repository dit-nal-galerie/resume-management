// src/components/ui/ButtonIcon.tsx
// H-01 (ADR-4): dekoratives Font-Awesome-Icon NEBEN einem sichtbaren Button-Label.
// Das Icon liefert keinen eigenen Accessible-Name (aria-hidden) - der Name des
// Buttons bleibt weiterhin ausschliesslich der Button-Text (i18n-Key).
import React from 'react';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

// Der Typ wird aus den FontAwesomeIcon-Props abgeleitet: react-fontawesome
// importiert IconProp nur intern und exportiert ihn selbst nicht - so ist kein
// zusaetzliches Package noetig.
type IconProp = React.ComponentProps<typeof FontAwesomeIcon>['icon'];

type Props = {
  icon: IconProp;
};

const ButtonIcon: React.FC<Props> = ({ icon }) => (
  <FontAwesomeIcon icon={icon} className="mr-2 inline-block h-4 w-4" aria-hidden="true" />
);

export default ButtonIcon;
