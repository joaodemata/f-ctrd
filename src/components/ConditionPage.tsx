import { useState, type FormEvent } from 'react';
import { listApis } from '../api/apis';
import { createCondition, type CronConditionBody } from '../api/conditions';
import { useApiMutation } from '../hooks/useApiMutation';
import { useApiQuery } from '../hooks/useApiQuery';
import type { ApiDefinition, CallbackInfo } from '../models/apiDefinition';
import { CatalogType, type Catalog } from '../models/catalog';
import { CONDITION_MIN_INTERVAL_SECONDS } from '../models/condition';
import { formatDuration } from '../utils/format';
import {
  ApiParameterInput,
  parameterRangeText,
  validateParameterValue,
  type ParameterDefinition,
} from './ApiParameterInput';
import { CallbackSelect } from './CallbackSelect';
import { CatalogSelect } from './CatalogSelect';
import { ConditionHookInfo } from './ConditionHookInfo';
import { ConditionsTable } from './ConditionsTable';
import { CopyButton } from './CopyButton';
import { ErrorBanner } from './ErrorBanner';
import { FormField } from './FormField';
import {
  EMPTY_VISIBILITY_FORM,
  VisibilityFields,
  validateVisibility,
  visibilityBody,
  visibilityServerErrors,
  type VisibilityFieldErrors,
  type VisibilityFormValues,
} from './VisibilityFields';
import { t } from '../i18n/language';

// C-TRD limita el listado de APIs a 100 por pagina; hoy hay pocas y caben en un select
const API_LIMIT = 100;

const INTERVAL_PRESETS = [
  { seconds: 60, label: '1 min' },
  { seconds: 900, label: '15 min' },
  { seconds: 3600, label: '1 h' },
  { seconds: 86400, label: t('1 dia', '1 day') },
];

// Quien cambia el status: el cronjob consultando una API, o un sistema externo por POST /hook/condition
type ConditionSource = 'cron' | 'webhook';

interface ConditionFormValues {
  source: ConditionSource;
  tag: string;
  name: string;
  description: string;
  typeCondition: Catalog | null;
  api: ApiDefinition | null;
  parameters: Record<string, string>;
  callback: CallbackInfo | null;
  parametersCallback: Record<string, string>;
  intervalSeconds: string;
  visibility: VisibilityFormValues;
}

const EMPTY_FORM: ConditionFormValues = {
  source: 'cron',
  tag: '',
  name: '',
  description: '',
  typeCondition: null,
  api: null,
  parameters: {},
  callback: null,
  parametersCallback: {},
  intervalSeconds: '3600',
  visibility: EMPTY_VISIBILITY_FORM,
};

// Las claves de la condicion del cronjob incluyen todas las de la de webhook
type FieldErrors = Partial<Record<keyof CronConditionBody, string>>;

// Valores iniciales de los parametros (de la API o del callback): el default o vacio
function defaultParameters(parameters: ParameterDefinition[]): Record<string, string> {
  return Object.fromEntries(parameters.map((parameter) => [parameter.name, parameter.defaultValue ?? '']));
}

function validateParameters(parameters: ParameterDefinition[], values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const parameter of parameters) {
    const message = validateParameterValue(parameter, values[parameter.name] ?? '');
    if (message) errors[parameter.name] = message;
  }
  return errors;
}

// Los parametros vacios no se envian: C-TRD usa el default si lo tiene
function filledParameters(values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
}

interface ParameterFieldsProps {
  parameters: ParameterDefinition[];
  values: Record<string, string>;
  errors: Record<string, string>;
  onChange: (name: string, value: string) => void;
}

// Un campo por parametro, segun su tipo de dato y sus opciones
function ParameterFields({ parameters, values, errors, onChange }: ParameterFieldsProps) {
  return (
    <div className="form-grid">
      {parameters.map((parameter) => (
        <FormField
          key={parameter.name}
          label={parameter.label || parameter.name}
          required={parameter.isRequired && parameter.defaultValue === null}
          as={parameter.name === 'idAsset' ? 'fieldset' : 'label'}
          error={errors[parameter.name]}
          hint={
            <>
              {parameter.description}
              {parameterRangeText(parameter) && t(` Valor ${parameterRangeText(parameter)}.`, ` Value ${parameterRangeText(parameter)}.`)}
              {parameter.defaultValue !== null && t(` Por defecto: ${parameter.defaultValue}.`, ` Default: ${parameter.defaultValue}.`)}
            </>
          }
        >
          <ApiParameterInput
            parameter={parameter}
            value={values[parameter.name] ?? ''}
            invalid={!!errors[parameter.name]}
            onChange={(value) => onChange(parameter.name, value)}
          />
        </FormField>
      ))}
    </div>
  );
}

export function ConditionPage() {
  const [values, setValues] = useState<ConditionFormValues>(EMPTY_FORM);
  const [clientErrors, setClientErrors] = useState<FieldErrors>({});
  const [parameterErrors, setParameterErrors] = useState<Record<string, string>>({});
  const [callbackParameterErrors, setCallbackParameterErrors] = useState<Record<string, string>>({});
  const [visibilityErrors, setVisibilityErrors] = useState<VisibilityFieldErrors>({});
  // Cambia al crear o limpiar: remonta los parametros (estado interno del selector de assets) y refresca el listado
  const [formKey, setFormKey] = useState(0);
  const mutation = useApiMutation(createCondition);

  const apis = useApiQuery((signal) => listApis({ limit: API_LIMIT }, signal), []);
  const apiOptions = apis.data?.apis ?? [];

  const set = <K extends keyof ConditionFormValues>(key: K, value: ConditionFormValues[K]) =>
    setValues((current) => ({ ...current, [key]: value }));

  const fieldError = (field: keyof CronConditionBody) => clientErrors[field] ?? mutation.error?.fieldErrors[field];

  const selectApi = (id: string) => {
    const api = apiOptions.find((item) => item.id === id) ?? null;
    setValues((current) => ({
      ...current,
      api,
      parameters: api ? defaultParameters(api.parameters) : {},
      callback: null,
      parametersCallback: {},
    }));
    setParameterErrors({});
    setCallbackParameterErrors({});
  };

  const selectCallback = (callback: CallbackInfo | null) => {
    setValues((current) => ({
      ...current,
      callback,
      parametersCallback: callback ? defaultParameters(callback.parameters) : {},
    }));
    setCallbackParameterErrors({});
  };

  const resetForm = () => {
    setValues(EMPTY_FORM);
    setClientErrors({});
    setParameterErrors({});
    setCallbackParameterErrors({});
    setVisibilityErrors({});
    setFormKey((key) => key + 1);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const { api, callback, typeCondition } = values;
    const webhook = values.source === 'webhook';

    const errors: FieldErrors = {};
    if (!values.tag.trim()) errors.tag = t('El tag es obligatorio.', 'The tag is required.');
    if (!values.name.trim()) errors.name = t('El nombre es obligatorio.', 'The name is required.');
    if (!values.description.trim()) errors.description = t('La descripcion es obligatoria.', 'The description is required.');
    if (!typeCondition) errors.idTypeCondition = t('Elige un tipo de condicion.', 'Choose a condition type.');
    if (!webhook && !api) errors.idApi = t('Elige una API.', 'Choose an API.');
    if (!webhook && !callback) errors.callbackFunction = t('Elige un callback.', 'Choose a callback.');
    const interval = Number(values.intervalSeconds);
    if (!Number.isInteger(interval) || interval < CONDITION_MIN_INTERVAL_SECONDS) {
      errors.intervalSeconds = t(
        `Debe ser un entero de al menos ${CONDITION_MIN_INTERVAL_SECONDS} segundos.`,
        `Must be a whole number of at least ${CONDITION_MIN_INTERVAL_SECONDS} seconds.`,
      );
    }

    // La condicion de webhook no tiene API ni callback: C-TRD ignora sus parametros
    const nextParameterErrors = webhook ? {} : validateParameters(api?.parameters ?? [], values.parameters);
    const nextCallbackParameterErrors = webhook
      ? {}
      : validateParameters(callback?.parameters ?? [], values.parametersCallback);
    const nextVisibilityErrors = validateVisibility(values.visibility);

    setClientErrors(errors);
    setParameterErrors(nextParameterErrors);
    setCallbackParameterErrors(nextCallbackParameterErrors);
    setVisibilityErrors(nextVisibilityErrors);
    if (
      !typeCondition ||
      Object.keys(errors).length > 0 ||
      Object.keys(nextParameterErrors).length > 0 ||
      Object.keys(nextCallbackParameterErrors).length > 0 ||
      Object.keys(nextVisibilityErrors).length > 0
    ) {
      return;
    }

    const common = {
      tag: values.tag.trim(),
      name: values.name.trim(),
      description: values.description.trim(),
      idTypeCondition: typeCondition.id,
      intervalSeconds: interval,
      ...visibilityBody(values.visibility),
    };
    let result;
    if (webhook) {
      result = await mutation.run({ ...common, isWebhookOnly: true });
    } else {
      if (!api || !callback) return;
      result = await mutation.run({
        ...common,
        idApi: api.id,
        parameters: filledParameters(values.parameters),
        callbackFunction: callback.id,
        parametersCallback: filledParameters(values.parametersCallback),
      });
    }
    if (result.ok) resetForm();
  };

  const webhook = values.source === 'webhook';
  const interval = Number(values.intervalSeconds);
  const validInterval = Number.isInteger(interval) && interval >= CONDITION_MIN_INTERVAL_SECONDS;
  const intervalText = validInterval ? formatDuration(Math.round(interval / 60)) : '';
  const intervalHint = webhook
    ? validInterval
      ? t(
          `El status Activo vence tras ${intervalText} si el hook no lo vuelve a enviar; entonces pasa a Inactiva.`,
          `The Active status expires after ${intervalText} unless the hook sends it again; then it becomes Inactive.`,
        )
      : t(
          `Cuanto dura el status Activo sin una nueva llamada al hook. Minimo ${CONDITION_MIN_INTERVAL_SECONDS} segundos.`,
          `How long the Active status lasts without a new hook call. At least ${CONDITION_MIN_INTERVAL_SECONDS} seconds.`,
        )
    : validInterval
      ? t(
          `Se evalua cada ${intervalText}. El cronjob corre cada minuto.`,
          `Evaluated every ${intervalText}. The cronjob runs every minute.`,
        )
      : t(
          `Minimo ${CONDITION_MIN_INTERVAL_SECONDS} segundos: el cronjob corre cada minuto.`,
          `At least ${CONDITION_MIN_INTERVAL_SECONDS} seconds: the cronjob runs every minute.`,
        );

  return (
    <main className="page">
      <div className="page__head">
        <div>
          <h1>{t('Nueva condicion', 'New condition')}</h1>
          <p className="muted small">
            {t(
              'Una condicion consulta una API de forma periodica y un callback decide si se cumple, o recibe su status de un sistema externo por webhook. Se asignan a los triggers.',
              'A condition queries an API periodically and a callback decides whether it is met, or it receives its status from an external system through a webhook. Conditions are assigned to triggers.',
            )}
          </p>
        </div>
      </div>

      {mutation.data && (
        <div className="success-banner" role="status">
          <div>
            <strong>{t('Condicion creada.', 'Condition created.')}</strong> {t('Queda ', 'It stays ')}
            <em>{t('Inactiva', 'Inactive')}</em>
            {mutation.data.idWebhook
              ? t(
                  ' hasta que el sistema externo envie STATUS-ACTIVE al hook de condiciones.',
                  ' until the external system sends STATUS-ACTIVE to the conditions hook.',
                )
              : t(' hasta que el cronjob la evalue y se cumpla.', ' until the cronjob evaluates it and it is met.')}
            <div className="copy-row">
              <code>{mutation.data.idCondition}</code>
              <CopyButton text={mutation.data.idCondition} />
            </div>
            {mutation.data.idWebhook && <ConditionHookInfo idWebhook={mutation.data.idWebhook} />}
          </div>
          <a className="button" href="#/triggers/nuevo">
            {t('Usarla en un trigger', 'Use it in a trigger')}
          </a>
        </div>
      )}

      <form className="panel panel--padded form" onSubmit={handleSubmit} noValidate>
        <FormField
          label={t('Origen del status', 'Status source')}
          as="fieldset"
          hint={
            webhook
              ? t(
                  'Un sistema externo (n8n, un script...) cambia el status con POST /hook/condition y el idWebhook que se muestra al crearla.',
                  'An external system (n8n, a script...) changes the status with POST /hook/condition and the idWebhook shown when it is created.',
                )
              : t(
                  'El cronjob consulta una API y un callback decide si se cumple.',
                  'The cronjob queries an API and a callback decides whether it is met.',
                )
          }
        >
          <span className="segmented" role="group">
            {(
              [
                { source: 'cron', label: t('API (cronjob)', 'API (cronjob)') },
                { source: 'webhook', label: 'Webhook' },
              ] as const
            ).map((item) => (
              <button
                key={item.source}
                type="button"
                className="button"
                aria-pressed={values.source === item.source}
                onClick={() => set('source', item.source)}
              >
                {item.label}
              </button>
            ))}
          </span>
        </FormField>

        <div className="form-grid">
          <FormField
            label="Tag"
            required
            error={fieldError('tag')}
            hint={t('Identificador unico de la condicion.', 'Unique identifier of the condition.')}
          >
            <input
              value={values.tag}
              onChange={(event) => set('tag', event.target.value)}
              placeholder="FED_RATE_HIKE_LIKELY"
              maxLength={100}
              aria-invalid={!!fieldError('tag')}
            />
          </FormField>
          <FormField label={t('Nombre', 'Name')} required error={fieldError('name')}>
            <input
              value={values.name}
              onChange={(event) => set('name', event.target.value)}
              placeholder={t('FED: bajada de tasa probable', 'FED: rate cut likely')}
              maxLength={200}
              aria-invalid={!!fieldError('name')}
            />
          </FormField>
          <FormField
            label={t('Tipo', 'Type')}
            required
            error={fieldError('idTypeCondition')}
            hint={values.typeCondition?.description}
          >
            <CatalogSelect
              type={CatalogType.Condition}
              value={values.typeCondition}
              onChange={(catalog) => set('typeCondition', catalog)}
              placeholder={t('Elige un tipo', 'Choose a type')}
              invalid={!!fieldError('idTypeCondition')}
            />
          </FormField>
        </div>

        <FormField label={t('Descripcion', 'Description')} required error={fieldError('description')}>
          <textarea
            value={values.description}
            onChange={(event) => set('description', event.target.value)}
            rows={2}
            maxLength={1000}
            aria-invalid={!!fieldError('description')}
          />
        </FormField>

        {!webhook && (
          <FormField label="API" required error={fieldError('idApi')}>
            <select
              value={values.api?.id ?? ''}
              onChange={(event) => selectApi(event.target.value)}
              disabled={apis.isLoading}
              aria-invalid={!!fieldError('idApi')}
            >
              <option value="" disabled>
                {apis.isLoading
                  ? t('Cargando…', 'Loading…')
                  : apiOptions.length === 0
                    ? t('No hay APIs activas', 'There are no active APIs')
                    : t('Elige una API', 'Choose an API')}
              </option>
              {apiOptions.map((api) => (
                <option key={api.id} value={api.id}>
                  {api.name} · {api.nameProvider}
                </option>
              ))}
            </select>
            {values.api?.description && <span className="form-field__hint">{values.api.description}</span>}
          </FormField>
        )}
        {!webhook && apis.error && <ErrorBanner error={apis.error} onRetry={apis.refetch} stale={!!apis.data} />}

        {!webhook && values.api && (
          <>
            <fieldset className="form-section" key={`${values.api.id}-${formKey}`}>
              <legend>{t('Parametros', 'Parameters')}</legend>
              {values.api.parameters.length === 0 ? (
                <p className="muted small">{t('Esta API no tiene parametros.', 'This API has no parameters.')}</p>
              ) : (
                <ParameterFields
                  parameters={values.api.parameters}
                  values={values.parameters}
                  errors={parameterErrors}
                  onChange={(name, value) =>
                    setValues((current) => ({ ...current, parameters: { ...current.parameters, [name]: value } }))
                  }
                />
              )}
            </fieldset>

            <FormField label="Callback" required error={fieldError('callbackFunction')}>
              <CallbackSelect
                responseFormat={values.api.responseFormat}
                value={values.callback?.id ?? ''}
                onChange={selectCallback}
                invalid={!!fieldError('callbackFunction')}
              />
            </FormField>

            {values.callback && values.callback.parameters.length > 0 && (
              <fieldset className="form-section" key={`${values.callback.id}-${formKey}`}>
                <legend>{t('Parametros del callback', 'Callback parameters')}</legend>
                <ParameterFields
                  parameters={values.callback.parameters}
                  values={values.parametersCallback}
                  errors={callbackParameterErrors}
                  onChange={(name, value) =>
                    setValues((current) => ({
                      ...current,
                      parametersCallback: { ...current.parametersCallback, [name]: value },
                    }))
                  }
                />
              </fieldset>
            )}
          </>
        )}

        <FormField
          label={
            webhook
              ? t('Vencimiento del status activo (segundos)', 'Active status expiry (seconds)')
              : t('Intervalo (segundos)', 'Interval (seconds)')
          }
          required error={fieldError('intervalSeconds')} hint={intervalHint}>
          <input
            type="number"
            inputMode="numeric"
            min={CONDITION_MIN_INTERVAL_SECONDS}
            step={1}
            value={values.intervalSeconds}
            onChange={(event) => set('intervalSeconds', event.target.value)}
            aria-invalid={!!fieldError('intervalSeconds')}
          />
          <span className="presets">
            {INTERVAL_PRESETS.map((preset) => (
              <button
                key={preset.seconds}
                type="button"
                className="button button--small"
                aria-pressed={interval === preset.seconds}
                onClick={() => set('intervalSeconds', String(preset.seconds))}
              >
                {preset.label}
              </button>
            ))}
          </span>
        </FormField>

        <VisibilityFields
          values={values.visibility}
          onChange={(visibility) => set('visibility', visibility)}
          errors={{ ...visibilityServerErrors(mutation.error), ...visibilityErrors }}
        />

        {mutation.error && <ErrorBanner error={mutation.error} />}

        <div className="form-actions">
          <button type="submit" className="button button--primary" disabled={mutation.isPending}>
            {mutation.isPending ? t('Creando…', 'Creating…') : t('Crear condicion', 'Create condition')}
          </button>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => {
              resetForm();
              mutation.reset();
            }}
            disabled={mutation.isPending}
          >
            {t('Limpiar', 'Clear')}
          </button>
        </div>
      </form>

      <ConditionsTable refreshKey={formKey} />
    </main>
  );
}
