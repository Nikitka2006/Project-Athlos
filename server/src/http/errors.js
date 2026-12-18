// Ошибка, которую можно показать клиенту: status — HTTP-код, fields — ошибки по полям формы
export class HttpError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}
