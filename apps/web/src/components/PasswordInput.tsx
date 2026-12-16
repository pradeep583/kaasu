import { useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";

/** A password or PIN box with an eye button to show what you typed. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <span className="secret">
      <input {...props} type={show ? "text" : "password"} />
      <button type="button" className="secret-eye" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide" : "Show"} aria-pressed={show}>
        {show ? <EyeOff size={20} aria-hidden /> : <Eye size={20} aria-hidden />}
      </button>
    </span>
  );
}
