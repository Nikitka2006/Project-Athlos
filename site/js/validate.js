// Athlos — проверка форм кодом (pr5).
// Все правила собраны в объекте RULES: каждое получает значение поля и форму и возвращает текст ошибки
// или пустую строку, если всё в порядке. Ошибки выводятся под полем, поле получает aria-invalid.
// Важно: это проверка для удобства пользователя. В реальном проекте те же правила повторяются на сервере (pr7).
(function () {
  const NAME = n => new RegExp("^[\\p{L}][\\p{L}'’.-]*(\\s+[\\p{L}][\\p{L}'’.-]*){" + n + ",}$", 'u');
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function phoneOk(v) {
    if (!/^\+?[\d\s()\-]+$/.test(v)) return false;               // только цифры, пробелы, скобки, дефис, плюс в начале
    const d = v.replace(/\D/g, '');
    if (v.startsWith('+') && d[0] !== '7') return d.length >= 11 && d.length <= 15; // международный номер
    return (d.length === 11 && /^[78]/.test(d)) || (d.length === 10 && d[0] === '9'); // российский номер
  }

  // имя поля -> правило. f — форма, нужна, когда правило зависит от формы
  const RULES = {
    fullname: (v, f) => {
      const words = f.id === 'ask' ? 0 : 1;                       // в форме вопроса достаточно имени, в остальных нужны имя и фамилия
      if (v.length < 2 || v.length > 80) return 'Введите ' + (words ? 'имя и фамилию' : 'имя') + ' (от 2 до 80 символов)';
      return NAME(words).test(v) ? '' : words ? 'Укажите имя и фамилию буквами, через пробел' : 'Имя может содержать только буквы';
    },
    email: v => (v.length <= 254 && EMAIL.test(v) ? '' : 'Введите адрес в формате name@mail.ru'),
    phone: v => (phoneOk(v) ? '' : 'Введите номер, например +7 900 000-00-00'),
    pass: (v, f) => {
      if (f.id === 'login') return '';                            // при входе формат пароля не проверяем, только что он не пустой
      if (v.length < 8) return 'Пароль не короче 8 символов';
      if (v.length > 72) return 'Пароль не длиннее 72 символов';
      if (!/\p{L}/u.test(v) || !/\d/.test(v)) return 'Нужна хотя бы одна буква и одна цифра';
      if (f.elements.email && v.toLowerCase() === f.elements.email.value.trim().toLowerCase()) return 'Пароль не должен совпадать с почтой';
      return '';
    },
    pass2: (v, f) => (v === f.elements.pass.value ? '' : 'Пароли не совпадают'),
    address: v => (v.length >= 8 && /\d/.test(v) ? '' : 'Укажите город, улицу и номер дома'),
    msg: v => (v.length >= 10 && v.length <= 1000 ? '' : 'Сообщение должно быть от 10 до 1000 символов')
  };

  const EMPTY = { agree: 'Нужно согласие на обработку данных' };

  // Проверка одного поля. Возвращает true, если поле корректно.
  function field(el, silent) {
    if (el.readOnly || el.disabled || el.type === 'hidden' || el.type === 'submit' || el.type === 'button') return true;
    const f = el.form, isCheck = el.type === 'checkbox';
    const v = isCheck ? '' : el.value.trim();
    let msg = '';
    if (isCheck) { if (el.required && !el.checked) msg = EMPTY[el.name] || 'Отметьте это поле'; }
    else if (!v) { if (el.required) msg = EMPTY[el.name] || 'Заполните это поле'; }
    else if (RULES[el.name]) msg = RULES[el.name](v, f);
    if (!silent) show(el, msg);
    return !msg;
  }

  function show(el, msg) {
    let box = el.closest('label, .field, .check');
    const id = 'err-' + (el.form.id || 'form') + '-' + el.name;
    let out = document.getElementById(id);
    if (!out) {
      out = document.createElement('small');
      out.id = id;
      out.className = 'field-err';
      out.setAttribute('role', 'alert');
      // в <label class="field"> ошибка идёт внутрь подписи, у чекбокса — сразу после неё
      if (box && el.type !== 'checkbox') box.append(out); else (box || el).after(out);
    }
    out.textContent = msg;
    if (msg) { el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', id); }
    else { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
  }

  // Проверка всей формы: показывает все ошибки сразу и ставит курсор в первое неверное поле.
  function form(f) {
    let first = null;
    [...f.elements].forEach(el => { if (!field(el) && !first) first = el; });
    if (first) first.focus();
    return !first;
  }

  // Подключение к форме: проверка при уходе из поля и «снятие» ошибки при исправлении.
  function attach(f) {
    f.noValidate = true;                                          // отключаем всплывающие подсказки браузера, показываем свои
    f.addEventListener('focusout', e => { if (e.target.name && e.target.value !== '') field(e.target); });
    f.addEventListener('input', e => { if (e.target.getAttribute && e.target.getAttribute('aria-invalid') === 'true') field(e.target); });
    f.addEventListener('change', e => { if (e.target.type === 'checkbox') field(e.target); });
    f.addEventListener('reset', () => f.querySelectorAll('.field-err').forEach(s => { s.textContent = ''; }));
  }
  document.querySelectorAll('#login, #reg, #order, #profile, #ask').forEach(attach);

  window.AthlosValidate = { form, field, phoneOk };
})();
