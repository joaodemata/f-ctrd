import { useState, type FormEvent } from 'react';
import { listApis } from '../api/apis';
import { updateUser, type UpdateMyUserBody, type UpdateUserBody } from '../api/auth';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import { useAuth } from '../hooks/useAuth';
import { USER_PRIVILEGE, isSuperUser, type User } from '../models/user';
import { ErrorBanner } from './ErrorBanner';
import { FormField } from './FormField';
import { t } from '../i18n/language';

// Limites de CreateUserFormat / UpdateMyUserFormat / UpdateUserFormat en C-TRD
export const USERNAME_MIN = 3;
export const USERNAME_MAX = 32;
export const NAME_MAX = 100;
export const EMAIL_MAX = 254;
export const USERNAME_PATTERN = /^[a-z0-9]+$/;
// Validacion basica; C-TRD aplica la regla email completa
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// chat_id de telegram: entero distinto de 0, negativo en grupos. Hasta 15 digitos para que Number lo guarde exacto
// (los de supergrupos tienen 13: -100xxxxxxxxxx)
const CHAT_ID_PATTERN = /^-?[1-9]\d{0,14}$/;
const QUANTITY_PATTERN = /^\d{1,6}$/;

type Errors<K extends string> = Partial<Record<K, string>>;

// Datos del perfil como texto de los inputs; vacio se envia como null (C-TRD borra el dato)
interface ProfileValues {
  email: string;
  name: string;
  lastName: string;
  telegramChatId: string;
}

type ProfileField = keyof ProfileValues;

function profileValuesFrom(user: User): ProfileValues {
  return {
    email: user.email ?? '',
    name: user.name ?? '',
    lastName: user.lastName ?? '',
    telegramChatId: user.config?.telegramChatId != null ? String(user.config.telegramChatId) : '',
  };
}

function validateProfile(values: ProfileValues): Errors<ProfileField> {
  const errors: Errors<ProfileField> = {};
  const email = values.email.trim();
  if (email && (email.length > EMAIL_MAX || !EMAIL_PATTERN.test(email))) errors.email = t('Email no valido.', 'Invalid email.');
  const maxName = t(`Maximo ${NAME_MAX} caracteres.`, `Maximum ${NAME_MAX} characters.`);
  if (values.name.trim().length > NAME_MAX) errors.name = maxName;
  if (values.lastName.trim().length > NAME_MAX) errors.lastName = maxName;
  const chatId = values.telegramChatId.trim();
  if (chatId && !CHAT_ID_PATTERN.test(chatId)) {
    errors.telegramChatId = t('Debe ser un numero entero distinto de 0.', 'It must be a whole number other than 0.');
  }
  return errors;
}

function profileBody(values: ProfileValues): UpdateMyUserBody {
  const chatId = values.telegramChatId.trim();
  return {
    email: values.email.trim().toLowerCase() || null,
    name: values.name.trim() || null,
    lastName: values.lastName.trim() || null,
    telegramChatId: chatId ? Number(chatId) : null,
  };
}

interface ProfileFieldsProps {
  values: ProfileValues;
  onChange: (field: ProfileField, value: string) => void;
  error: (field: ProfileField) => string | undefined;
  disabled: boolean;
}

// Email, nombre, apellido y chat_id de telegram: los mismos en "Mis datos" y en la edicion del super usuario
function ProfileFields({ values, onChange, error, disabled }: ProfileFieldsProps) {
  return (
    <>
      <FormField label="Email" error={error('email')}>
        <input
          type="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={values.email}
          onChange={(event) => onChange('email', event.target.value)}
          disabled={disabled}
          aria-invalid={!!error('email')}
        />
      </FormField>
      <FormField label={t('Nombre', 'First name')} error={error('name')}>
        <input
          type="text"
          autoComplete="given-name"
          maxLength={NAME_MAX}
          value={values.name}
          onChange={(event) => onChange('name', event.target.value)}
          disabled={disabled}
          aria-invalid={!!error('name')}
        />
      </FormField>
      <FormField label={t('Apellido', 'Last name')} error={error('lastName')}>
        <input
          type="text"
          autoComplete="family-name"
          maxLength={NAME_MAX}
          value={values.lastName}
          onChange={(event) => onChange('lastName', event.target.value)}
          disabled={disabled}
          aria-invalid={!!error('lastName')}
        />
      </FormField>
      <FormField
        label={t('Chat id de Telegram', 'Telegram chat id')}
        error={error('telegramChatId')}
        hint={t(
          'El numero de tu chat con el bot de Telegram (no tu @usuario); negativo en grupos. Vacio no recibe mensajes.',
          'The number of your chat with the Telegram bot (not your @username); negative for groups. Empty receives no messages.',
        )}
      >
        <input
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={16}
          value={values.telegramChatId}
          onChange={(event) => onChange('telegramChatId', event.target.value.trim())}
          disabled={disabled}
          aria-invalid={!!error('telegramChatId')}
        />
      </FormField>
    </>
  );
}

// PUT /auth/update/me: cualquier usuario con sesion. Reemplaza los cuatro datos: un campo vacio lo borra
export function EditProfileForm({ user, onSaved }: { user: User; onSaved?: () => void }) {
  const auth = useAuth();
  const [values, setValues] = useState<ProfileValues>(() => profileValuesFrom(user));
  const [clientErrors, setClientErrors] = useState<Errors<ProfileField>>({});
  const mutation = useApiMutation(auth.updateProfile);

  const fieldError = (field: ProfileField) => clientErrors[field] ?? mutation.error?.fieldErrors[field];

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = validateProfile(values);
    setClientErrors(errors);
    if (Object.keys(errors).length > 0) return;
    const result = await mutation.run(profileBody(values));
    if (!result.ok) return;
    setValues(profileValuesFrom(result.data));
    onSaved?.();
  };

  return (
    <form className="panel panel--padded form" onSubmit={handleSubmit} noValidate aria-labelledby="edit-profile">
      <div>
        <h2 id="edit-profile">{t('Mis datos', 'My details')}</h2>
        <p className="muted small">
          {t(
            'Un campo vacio borra el dato guardado. El usuario y el privilegio solo los cambia el super usuario.',
            'An empty field deletes the saved value. Only the super user changes the username and the privilege.',
          )}
        </p>
      </div>

      {mutation.data && (
        <div className="success-banner" role="status">
          <strong>{t('Datos actualizados.', 'Details updated.')}</strong>
        </div>
      )}

      <ProfileFields
        values={values}
        onChange={(field, value) => setValues((current) => ({ ...current, [field]: value }))}
        error={fieldError}
        disabled={mutation.isPending}
      />

      {mutation.error && mutation.error.kind !== 'validation' && <ErrorBanner error={mutation.error} />}

      <div className="form-actions">
        <button type="submit" className="button button--primary" disabled={mutation.isPending}>
          {mutation.isPending ? t('Guardando…', 'Saving…') : t('Guardar', 'Save')}
        </button>
      </div>
    </form>
  );
}

interface AccessValues {
  username: string;
  idTypePrivilege: string;
  isActive: boolean;
  maxTriggersQuantity: string;
  maxConditionsQuantity: string;
  availableApis: string[];
}

type UserField = ProfileField | Exclude<keyof AccessValues, 'availableApis'> | 'availableApis';

function accessValuesFrom(user: User): AccessValues {
  return {
    username: user.username,
    idTypePrivilege: user.idTypePrivilege,
    isActive: user.isActive,
    maxTriggersQuantity: user.maxTriggersQuantity != null ? String(user.maxTriggersQuantity) : '',
    maxConditionsQuantity: user.maxConditionsQuantity != null ? String(user.maxConditionsQuantity) : '',
    availableApis: user.availableApis ?? [],
  };
}

function validateAccess(values: AccessValues): Errors<UserField> {
  const errors: Errors<UserField> = {};
  const username = values.username.trim();
  if (username.length < USERNAME_MIN || username.length > USERNAME_MAX) {
    errors.username = t(`Entre ${USERNAME_MIN} y ${USERNAME_MAX} caracteres.`, `Between ${USERNAME_MIN} and ${USERNAME_MAX} characters.`);
  } else if (!USERNAME_PATTERN.test(username)) {
    errors.username = t('Solo minusculas y numeros, sin espacios.', 'Only lowercase letters and digits, no spaces.');
  }
  const wholeNumber = t('Numero entero de 0 en adelante, vacio es sin limite.', 'Whole number from 0, empty is no limit.');
  if (values.maxTriggersQuantity.trim() && !QUANTITY_PATTERN.test(values.maxTriggersQuantity.trim())) {
    errors.maxTriggersQuantity = wholeNumber;
  }
  if (values.maxConditionsQuantity.trim() && !QUANTITY_PATTERN.test(values.maxConditionsQuantity.trim())) {
    errors.maxConditionsQuantity = wholeNumber;
  }
  return errors;
}

function optionalQuantity(value: string): number | null {
  return value.trim() ? Number(value.trim()) : null;
}

// Indice de C-TRD (availableApis[i]) de un error de una API: se muestra bajo el grupo
function apisError(fieldErrors: Record<string, string> | undefined): string | undefined {
  if (!fieldErrors) return undefined;
  const key = Object.keys(fieldErrors).find((name) => name === 'availableApis' || name.startsWith('availableApis['));
  return key ? fieldErrors[key] : undefined;
}

interface EditUserFormProps {
  user: User;
  onClose: () => void;
  onSaved: (user: User) => void;
}

// PUT /auth/update/user: el super usuario reemplaza todos los datos de un usuario (la contraseña va aparte). C-TRD
// cierra las sesiones del usuario si cambia el username o el privilegio o se desactiva. Solo existe un super usuario:
// no se le puede quitar el privilegio ni desactivar, y nadie mas puede recibirlo
export function EditUserForm({ user, onClose, onSaved }: EditUserFormProps) {
  const auth = useAuth();
  const [profile, setProfile] = useState<ProfileValues>(() => profileValuesFrom(user));
  const [access, setAccess] = useState<AccessValues>(() => accessValuesFrom(user));
  const [clientErrors, setClientErrors] = useState<Errors<UserField>>({});
  const [savedUser, setSavedUser] = useState<User | null>(null);
  const mutation = useApiMutation(updateUser);
  // C-TRD acepta cualquier API no borrada; el listado trae solo las activas (max 100)
  const apis = useApiQuery((signal) => listApis({ limit: 100 }, signal), []);

  const targetIsSuperUser = isSuperUser(user);
  const isSelf = user.id === auth.user?.id;
  const usernameChanged = access.username.trim() !== user.username;
  const privilegeChanged = access.idTypePrivilege !== user.idTypePrivilege;
  const closesSessions = usernameChanged || privilegeChanged || (user.isActive && !access.isActive);
  const privileges = targetIsSuperUser ? [USER_PRIVILEGE.superUser] : [USER_PRIVILEGE.genericUser, USER_PRIVILEGE.agent];

  const fieldError = (field: UserField) =>
    clientErrors[field] ?? (field === 'availableApis' ? apisError(mutation.error?.fieldErrors) : mutation.error?.fieldErrors[field]);

  const setAccessField = <K extends keyof AccessValues>(key: K, value: AccessValues[K]) =>
    setAccess((current) => ({ ...current, [key]: value }));

  const toggleApi = (id: string) =>
    setAccessField(
      'availableApis',
      access.availableApis.includes(id) ? access.availableApis.filter((item) => item !== id) : [...access.availableApis, id],
    );

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const errors = { ...validateProfile(profile), ...validateAccess(access) };
    setClientErrors(errors);
    setSavedUser(null);
    if (Object.keys(errors).length > 0) return;

    const body: UpdateUserBody = {
      ...profileBody(profile),
      idUser: user.id,
      username: access.username.trim(),
      idTypePrivilege: access.idTypePrivilege,
      isActive: access.isActive,
      maxTriggersQuantity: optionalQuantity(access.maxTriggersQuantity),
      maxConditionsQuantity: optionalQuantity(access.maxConditionsQuantity),
      availableApis: access.availableApis,
    };
    const result = await mutation.run(body);
    if (!result.ok) return;
    setSavedUser(result.data);
    setProfile(profileValuesFrom(result.data));
    setAccess(accessValuesFrom(result.data));
    onSaved(result.data);
    if (isSelf) {
      // Cambiar el propio username cierra la sesion actual en C-TRD: se vuelve a iniciar con el nuevo
      if (usernameChanged) void auth.logout();
      else auth.applyUser(result.data);
    }
  };

  // APIs guardadas que no vienen en el listado (inactivas o mas alla de las 100): se conservan y se pueden quitar
  const listed = apis.data?.apis ?? [];
  const unlisted = access.availableApis.filter((id) => !listed.some((item) => item.id === id));

  return (
    <form className="form" onSubmit={handleSubmit} noValidate>
      <FormField
        label={t('Usuario', 'Username')}
        required
        error={fieldError('username')}
        hint={t(
          `${USERNAME_MIN} a ${USERNAME_MAX} minusculas o numeros. Con el inicia sesion.`,
          `${USERNAME_MIN} to ${USERNAME_MAX} lowercase letters or digits. Used to log in.`,
        )}
      >
        <input
          type="text"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={USERNAME_MAX}
          value={access.username}
          onChange={(event) => setAccessField('username', event.target.value.toLowerCase())}
          disabled={mutation.isPending}
          aria-invalid={!!fieldError('username')}
        />
      </FormField>
      <FormField
        label={t('Privilegio', 'Privilege')}
        required
        error={fieldError('idTypePrivilege')}
        hint={targetIsSuperUser ? t('Solo existe un super usuario: no cambia.', 'There is only one super user: it does not change.') : undefined}
      >
        <select
          value={access.idTypePrivilege}
          onChange={(event) => setAccessField('idTypePrivilege', event.target.value)}
          disabled={mutation.isPending || targetIsSuperUser}
          aria-invalid={!!fieldError('idTypePrivilege')}
        >
          {privileges.map((privilege) => (
            <option key={privilege.id} value={privilege.id}>
              {t(privilege.label)}
            </option>
          ))}
        </select>
      </FormField>
      <label className="check-field">
        <input
          type="checkbox"
          checked={access.isActive}
          onChange={(event) => setAccessField('isActive', event.target.checked)}
          disabled={mutation.isPending || targetIsSuperUser}
        />
        <span>
          {t('Activo', 'Active')}
          <span className="form-field__hint">
            {targetIsSuperUser
              ? t('El super usuario no puede desactivarse.', 'The super user cannot be deactivated.')
              : t('Un usuario inactivo no puede iniciar sesion.', 'An inactive user cannot log in.')}
          </span>
        </span>
      </label>

      <ProfileFields
        values={profile}
        onChange={(field, value) => setProfile((current) => ({ ...current, [field]: value }))}
        error={fieldError}
        disabled={mutation.isPending}
      />

      <FormField label={t('Maximo de triggers', 'Max triggers')} error={fieldError('maxTriggersQuantity')} hint={t('Vacio es sin limite.', 'Empty is no limit.')}>
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={access.maxTriggersQuantity}
          onChange={(event) => setAccessField('maxTriggersQuantity', event.target.value.trim())}
          disabled={mutation.isPending}
          aria-invalid={!!fieldError('maxTriggersQuantity')}
        />
      </FormField>
      <FormField
        label={t('Maximo de condiciones', 'Max conditions')}
        error={fieldError('maxConditionsQuantity')}
        hint={t('Vacio es sin limite.', 'Empty is no limit.')}
      >
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          value={access.maxConditionsQuantity}
          onChange={(event) => setAccessField('maxConditionsQuantity', event.target.value.trim())}
          disabled={mutation.isPending}
          aria-invalid={!!fieldError('maxConditionsQuantity')}
        />
      </FormField>

      <FormField
        as="fieldset"
        label={t('APIs disponibles', 'Available APIs')}
        error={fieldError('availableApis')}
        hint={t('APIs que puede usar en sus condiciones. Ninguna marcada: aun sin restriccion.', 'APIs usable in their conditions. None checked: not restricted yet.')}
      >
        {apis.error && <ErrorBanner error={apis.error} onRetry={apis.refetch} />}
        {apis.isLoading ? (
          <p className="muted small">{t('Cargando APIs…', 'Loading APIs…')}</p>
        ) : (
          <div className="option-list">
            {listed.map((item) => (
              <label key={item.id} className="option-list__item">
                <input
                  type="checkbox"
                  checked={access.availableApis.includes(item.id)}
                  onChange={() => toggleApi(item.id)}
                  disabled={mutation.isPending}
                />
                <span>
                  <strong>{item.name}</strong>
                  <span className="muted small"> · {item.nameProvider}</span>
                </span>
              </label>
            ))}
            {unlisted.map((id) => (
              <label key={id} className="option-list__item">
                <input type="checkbox" checked onChange={() => toggleApi(id)} disabled={mutation.isPending} />
                <span>
                  <code className="small">{id}</code>
                  <span className="muted small"> · {t('no esta en el listado de APIs activas', 'not in the active APIs list')}</span>
                </span>
              </label>
            ))}
            {listed.length === 0 && unlisted.length === 0 && <p className="muted small">{t('No hay APIs.', 'There are no APIs.')}</p>}
          </div>
        )}
      </FormField>

      {closesSessions && (
        <p className="form-field__hint" role="note">
          {isSelf && usernameChanged
            ? t(
                'Cambiar tu usuario cierra tu sesion: vuelve a iniciarla con el usuario nuevo.',
                'Changing your username logs you out: log in again with the new username.',
              )
            : t(
                'Al guardar se cierran todas las sesiones de este usuario (cambia el usuario, el privilegio o se desactiva).',
                'Saving closes every session of this user (username or privilege change, or deactivation).',
              )}
        </p>
      )}

      {mutation.error && mutation.error.kind !== 'validation' && <ErrorBanner error={mutation.error} />}

      {/* Junto a los botones: el dialog queda desplazado hasta el final al guardar */}
      {savedUser && (
        <div className="success-banner" role="status">
          <strong>{t(`Usuario ${savedUser.username} actualizado.`, `User ${savedUser.username} updated.`)}</strong>
        </div>
      )}

      <div className="form-actions">
        <button type="submit" className="button button--primary" disabled={mutation.isPending}>
          {mutation.isPending ? t('Guardando…', 'Saving…') : t('Guardar cambios', 'Save changes')}
        </button>
        <button type="button" className="button button--ghost" onClick={onClose} disabled={mutation.isPending}>
          {savedUser ? t('Cerrar', 'Close') : t('Cancelar', 'Cancel')}
        </button>
      </div>
    </form>
  );
}
