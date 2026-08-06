import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type ToastType = 'success' | 'alert' | 'info';
interface ToastItem { id: number; title: string; message?: string; type: ToastType }

interface ToastContextValue {
  toast: (title: string, message?: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const counter = useRef(0);

  const remove = useCallback((id: number) => {
    setItems(prev => prev.filter(i => i.id !== id));
  }, []);

  const toast = useCallback((title: string, message?: string, type: ToastType = 'info') => {
    const id = ++counter.current;
    setItems(prev => [...prev, { id, title, message, type }]);
    setTimeout(() => remove(id), 4500);
  }, [remove]);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="toast-rack">
        {items.map(item => (
          <div key={item.id} className={`toast${item.type === 'success' ? ' toast-success' : item.type === 'alert' ? ' toast-alert' : ''}`}>
            <span>{item.type === 'success' ? '✓' : item.type === 'alert' ? '⚠️' : 'ℹ️'}</span>
            <div style={{ flex: 1 }}>
              <div className="toast-title">{item.title}</div>
              {item.message && <div className="toast-msg">{item.message}</div>}
            </div>
            <button className="close" onClick={() => remove(item.id)}>×</button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
