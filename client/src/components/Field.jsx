// Поля формы с подписью и текстом ошибки. form — результат useForm().
export function ErrorText({ name, errors }) {
  return errors[name] ? <small id={'err-' + name} className="field-err" role="alert">{errors[name]}</small> : null;
}

export function Field({ label, form, name, as: Tag = 'input', children, ...rest }) {
  return (
    <label className="field">
      {label}
      <Tag {...form.bind(name)} {...rest}>{children}</Tag>
      <ErrorText name={name} errors={form.errors} />
    </label>
  );
}

export function Check({ label, form, name }) {
  return (
    <>
      <label className="check">
        <input type="checkbox" name={name} checked={!!form.values[name]} onChange={e => form.set(name, e.target.checked)}
          aria-invalid={form.errors[name] ? 'true' : undefined} />
        {label}
      </label>
      <ErrorText name={name} errors={form.errors} />
    </>
  );
}
