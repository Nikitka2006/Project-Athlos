import { createContext, useCallback, useContext, useRef, useState } from 'react';

const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [text, setText] = useState('');
  const [show, setShow] = useState(false);
  const timer = useRef(0);
  const toast = useCallback(message => {
    setText(message); setShow(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setShow(false), 2000);
  }, []);
  return (
    <Ctx.Provider value={toast}>
      {children}
      <div id="toast" role="status" className={show ? 'show' : ''}>{text}</div>
    </Ctx.Provider>
  );
}
