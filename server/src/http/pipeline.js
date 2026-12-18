// Конвейер обработки запроса. Каждое звено (middleware) получает контекст и функцию next:
// всё, что написано до `await next()`, выполняется «на входе», всё после — «на выходе».
export function compose(middleware) {
  return function run(ctx, last) {
    let index = -1;
    function dispatch(i) {
      if (i <= index) return Promise.reject(new Error('next() вызван дважды'));
      index = i;
      const fn = i === middleware.length ? last : middleware[i];
      if (!fn) return Promise.resolve();
      try { return Promise.resolve(fn(ctx, () => dispatch(i + 1))); }
      catch (err) { return Promise.reject(err); }
    }
    return dispatch(0);
  };
}
