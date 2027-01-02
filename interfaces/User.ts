export interface User {
  loginid?: number;
  loginname: string;
  password?: string;
  password2?: string;
  name: string;
  email: string;
  anrede: number;
  title?: number;
  city: string;
  street: string;
  houseNumber: string;
  postalCode: string;
  phone?: string;
  mobile?: string;
  isNew?: boolean;
  keywords?: string | null;
}
