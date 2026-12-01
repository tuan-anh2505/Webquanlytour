import { useEffect, useRef, useState } from 'react';
import './FormField.css';

/** Dùng lịch của trình duyệt. Ô trống chỉ hiện định dạng khi có focus để vẫn nhập được bằng bàn phím. */
export function DateInput({ type = 'date', value, defaultValue, onChange, className, ...props }) {
  const inputRef = useRef(null);
  const [enteredValue, setEnteredValue] = useState(defaultValue || '');
  const controlled = value !== undefined;
  const isEmpty = !(controlled ? value : enteredValue);

  useEffect(() => {
    const input = inputRef.current;
    if (controlled || !input.form) return;
    const form = input.form;
    let frame;
    const syncAfterReset = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setEnteredValue(input.value));
    };
    form.addEventListener('reset', syncAfterReset);
    return () => {
      cancelAnimationFrame(frame);
      form.removeEventListener('reset', syncAfterReset);
    };
  }, [controlled]);

  function updateDate(event) {
    if (!controlled) setEnteredValue(event.target.value);
    onChange?.(event);
  }

  return <input
    {...props}
    ref={inputRef}
    type={type}
    value={value}
    defaultValue={defaultValue}
    className={className ? 'date-input ' + className : 'date-input'}
    data-empty={isEmpty}
    onChange={updateDate}
  />;
}

/** Nhãn và input thống nhất; các biểu mẫu vẫn dùng validation phía backend. */
export function FormField({ label, name, as = 'input', children, hint, ...props }) {
  const Control = as === 'input' && ['date', 'datetime-local'].includes(props.type) ? DateInput : as;
  return <label className="field"><span>{label}{props.required && <b aria-hidden="true"> *</b>}</span><Control name={name} {...props}>{children}</Control>{hint && <small>{hint}</small>}</label>;
}
