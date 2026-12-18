// Показывает «Загрузка…» или ошибку, пока данных нет. Когда данные есть, ничего не рисует.
export default function Status({ state }) {
  if (state.data) return null;
  if (state.error) {
    return (
      <div className="state">
        <p>{state.error.message || 'Не удалось загрузить данные'}</p>
        <button className="btn sm" onClick={state.reload}>Повторить</button>
      </div>
    );
  }
  return <div className="state">Загрузка…</div>;
}
