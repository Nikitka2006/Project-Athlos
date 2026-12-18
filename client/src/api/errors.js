// Ошибка запроса к API: status — HTTP-код, fields — ошибки по полям формы ({ email: 'текст' })
export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
