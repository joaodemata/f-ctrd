import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  getMe,
  login as loginRequest,
  logout as logoutRequest,
  updateMe,
  updatePassword,
  type LoginBody,
  type UpdateMyUserBody,
  type UpdatePasswordBody,
} from '../api/auth';
import type { ApiError } from '../api/errors';
import { clearSession, getSessionToken, saveSession, subscribeSession } from '../api/session';
import type { ApiResult } from '../api/types';
import { isSuperUser, type User } from '../models/user';

// checking: hay un token guardado y se esta consultando /auth/me
export type AuthStatus = 'checking' | 'anonymous' | 'authenticated';

export interface AuthState {
  status: AuthStatus;
  user: User | null;
  isSuperUser: boolean;
  // Error de la ultima validacion del token guardado (por ejemplo C-TRD caido)
  error: ApiError | undefined;
  login: (body: LoginBody, signal?: AbortSignal) => Promise<ApiResult<User>>;
  logout: () => Promise<void>;
  // Cambia la contraseña del usuario de la sesion y guarda el token nuevo que entrega C-TRD
  changePassword: (body: UpdatePasswordBody, signal?: AbortSignal) => Promise<ApiResult<null>>;
  // PUT /auth/update/me: actualiza el perfil del usuario de la sesion y guarda el usuario que retorna C-TRD
  updateProfile: (body: UpdateMyUserBody, signal?: AbortSignal) => Promise<ApiResult<User>>;
  // Reemplaza el usuario de la sesion por uno actualizado en otra ruta (el super usuario editandose en el listado)
  applyUser: (updated: User) => void;
}

const AuthContext = createContext<AuthState | null>(null);

// La sesion es opcional: sin ella se usan las rutas publicas y las del super usuario se ocultan
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() => (getSessionToken() ? 'checking' : 'anonymous'));
  const [error, setError] = useState<ApiError>();

  // Valida el token guardado al cargar la pagina
  useEffect(() => {
    if (!getSessionToken()) return;
    const controller = new AbortController();
    void getMe(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.ok) {
        setUser(result.data);
        setStatus('authenticated');
        return;
      }
      // Un token rechazado ya lo borro client.ts; con otro error se conserva para el proximo intento
      if (result.error.kind !== 'aborted') setError(result.error);
      setUser(null);
      setStatus('anonymous');
    });
    return () => controller.abort();
  }, []);

  // Si C-TRD rechaza el token en cualquier peticion la sesion se cierra aqui tambien
  useEffect(
    () =>
      subscribeSession(() => {
        if (getSessionToken()) return;
        setUser(null);
        setStatus('anonymous');
      }),
    [],
  );

  const login = useCallback(async (body: LoginBody, signal?: AbortSignal): Promise<ApiResult<User>> => {
    const result = await loginRequest(body, signal);
    if (!result.ok) return result;
    saveSession(result.data.token, result.data.expiresAt);
    setUser(result.data.user);
    setStatus('authenticated');
    setError(undefined);
    return { ok: true, data: result.data.user, meta: result.meta };
  }, []);

  // El token se olvida aunque C-TRD no responda; la sesion del servidor vence sola
  const logout = useCallback(async () => {
    if (getSessionToken()) await logoutRequest();
    clearSession();
    setUser(null);
    setStatus('anonymous');
  }, []);

  // C-TRD cierra todas las sesiones del usuario (tambien la actual) y abre una nueva para este dispositivo
  const changePassword = useCallback(async (body: UpdatePasswordBody, signal?: AbortSignal): Promise<ApiResult<null>> => {
    const result = await updatePassword(body, signal);
    if (!result.ok) return result;
    saveSession(result.data.token, result.data.expiresAt);
    return { ok: true, data: null, meta: result.meta };
  }, []);

  const updateProfile = useCallback(async (body: UpdateMyUserBody, signal?: AbortSignal): Promise<ApiResult<User>> => {
    const result = await updateMe(body, signal);
    if (result.ok) setUser(result.data);
    return result;
  }, []);

  const applyUser = useCallback((updated: User) => {
    setUser((current) => (current && current.id === updated.id ? updated : current));
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      status,
      user,
      isSuperUser: isSuperUser(user),
      error,
      login,
      logout,
      changePassword,
      updateProfile,
      applyUser,
    }),
    [status, user, error, login, logout, changePassword, updateProfile, applyUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const auth = useContext(AuthContext);
  if (!auth) throw new Error('useAuth se usa dentro de AuthProvider');
  return auth;
}
