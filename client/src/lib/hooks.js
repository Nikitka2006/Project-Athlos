import { useEffect, useRef, useState } from 'react';

// Загрузка данных: { data, error, loading, reload }. Устаревшие ответы игнорируются.
export function useAsync(fn, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setState(s => ({ ...s, loading: true, error: null }));
    fn().then(
      data => { if (!cancelled) setState({ data, error: null, loading: false }); },
      error => { if (!cancelled) setState({ data: null, error, loading: false }); }
    );
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick(t => t + 1) };
}

// Состояние, которое сохраняется в localStorage
export function useStored(key, initial) {
  const [value, setValue] = useState(() => {
    try { const raw = localStorage.getItem(key); return raw === null ? initial : JSON.parse(raw); } catch { return initial; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* приватный режим */ } }, [key, value]);
  return [value, setValue];
}

// Заголовок вкладки. Формулировки совпадают с теми, что сервер подставляет в HTML (server/src/seo/pages.js).
export const SITE = 'Athlos';
export function useTitle(title) {
  useEffect(() => { document.title = title; }, [title]);
}

// Форма: значения, ошибки, проверка при уходе из поля и при отправке
export function useForm(initial, schema) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const ref = useRef(null);
  const valuesRef = useRef(values); valuesRef.current = values;

  const runRules = (name, v, all) => (schema[name] || []).reduce((msg, rule) => msg || rule(v, all), '');

  const check = (name, v = valuesRef.current[name], all = valuesRef.current) => {
    const msg = runRules(name, v, all);
    setErrors(e => ((e[name] || '') === msg ? e : { ...e, [name]: msg }));
    return msg;
  };

  const set = (name, v) => {
    setValues(s => ({ ...s, [name]: v }));
    if (errors[name]) check(name, v, { ...valuesRef.current, [name]: v });
  };
  const bind = name => ({
    name,
    value: values[name],
    onChange: e => set(name, e.target.value),
    onBlur: () => { if (values[name] !== '') check(name); },
    'aria-invalid': errors[name] ? 'true' : undefined,
    'aria-describedby': errors[name] ? 'err-' + name : undefined
  });

  const handle = onValid => async e => {
    e.preventDefault();
    setFormError('');
    const all = {};
    for (const name of Object.keys(schema)) { const m = runRules(name, values[name], values); if (m) all[name] = m; }
    setErrors(all);
    const first = Object.keys(all)[0];
    if (first) { ref.current?.querySelector(`[name="${first}"]`)?.focus(); return; }
    setSubmitting(true);
    try { await onValid(values); }
    catch (err) {
      if (err.fields) { setErrors(err.fields); ref.current?.querySelector(`[name="${Object.keys(err.fields)[0]}"]`)?.focus(); }
      else setFormError(err.message || 'Что-то пошло не так');
    } finally { setSubmitting(false); }
  };

  return { values, errors, set, setValues, bind, handle, formError, setFormError, submitting, ref };
}
