import { useEffect, useState } from 'react';
import { currentUser, onUser, type User } from './api';

export function useUser(): User | null {
  const [u, setU] = useState<User | null>(currentUser);
  useEffect(() => onUser(setU), []);
  return u;
}
