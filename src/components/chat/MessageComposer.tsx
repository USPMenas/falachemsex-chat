import { useLayoutEffect, useRef, type FormEvent, type KeyboardEvent } from 'react';
import { ArrowUp, Square, X } from 'lucide-react';
import { MESSAGE_INPUT_ID } from '../../app/ids';
import { MAX_MESSAGE_LENGTH } from '../../hooks/useChat';
import styles from './MessageComposer.module.css';

const MAX_HEIGHT = 192;
const WARN_AT = MAX_MESSAGE_LENGTH - 200;

interface MessageComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
  generating: boolean;
}

export function MessageComposer({
  value,
  onChange,
  onSend,
  onStop,
  generating,
}: MessageComposerProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const length = value.length;
  const tooLong = length > MAX_MESSAGE_LENGTH;
  const canSend = value.trim() !== '' && !tooLong && !generating;
  const limitState = tooLong ? 'over' : length >= WARN_AT ? 'near' : 'ok';

  // Crescimento automático até ~8 linhas; depois, rolagem interna.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    const height = el.scrollHeight;
    el.style.height = `${Math.min(height, MAX_HEIGHT)}px`;
    el.style.overflowY = height > MAX_HEIGHT ? 'auto' : 'hidden';
  }, [value]);

  const submit = () => {
    if (!canSend) return;
    onSend(value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Durante composição IME (ex.: acentos em alguns teclados), Enter confirma o caractere.
    if (
      event.key !== 'Enter' ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    )
      return;
    event.preventDefault();
    submit();
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  return (
    <form className={styles.form} onSubmit={onSubmit} aria-label="Enviar pergunta">
      <div className={`${styles.box} ${tooLong ? styles.invalid : ''}`}>
        <label htmlFor={MESSAGE_INPUT_ID} className="visually-hidden">
          Sua mensagem
        </label>
        <textarea
          id={MESSAGE_INPUT_ID}
          ref={ref}
          rows={1}
          className={styles.input}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          readOnly={generating}
          aria-disabled={generating || undefined}
          aria-invalid={tooLong || undefined}
          aria-describedby="composer-limit composer-disclaimer composer-hint"
          placeholder="Pergunte sobre substâncias, interações, prevenção ou redução de danos…"
          autoComplete="off"
          spellCheck
        />
        {value && !generating && (
          <button
            type="button"
            className={styles.clear}
            aria-label="Limpar texto"
            onClick={() => {
              onChange('');
              ref.current?.focus();
            }}
          >
            <X aria-hidden="true" size={18} strokeWidth={2.2} />
          </button>
        )}
        {generating ? (
          <button
            type="button"
            className={styles.stop}
            onClick={onStop}
            aria-label="Interromper resposta"
          >
            <Square aria-hidden="true" size={14} fill="currentColor" />
            Parar
          </button>
        ) : (
          <button
            type="submit"
            className={styles.send}
            disabled={!canSend}
            aria-label="Enviar mensagem"
          >
            <ArrowUp aria-hidden="true" size={20} strokeWidth={2.6} />
          </button>
        )}
      </div>

      <p
        id="composer-limit"
        className={`${styles.limit} ${limitState === 'ok' ? 'visually-hidden' : ''}`}
      >
        <span aria-live="polite">
          {limitState === 'over'
            ? `Sua mensagem passou do limite de ${MAX_MESSAGE_LENGTH} caracteres. Encurte o texto para enviar.`
            : limitState === 'near'
              ? `Você está perto do limite de ${MAX_MESSAGE_LENGTH} caracteres.`
              : ''}
        </span>
        {limitState !== 'ok' && (
          <span className={styles.count} aria-hidden="true">
            {length}/{MAX_MESSAGE_LENGTH}
          </span>
        )}
      </p>

      <div className={styles.meta}>
        <p id="composer-disclaimer" className={styles.disclaimer}>
          O FalaChemsex Chat pode cometer erros. Em situações de risco, procure atendimento
          profissional.
        </p>
        <p id="composer-hint" className={styles.hint}>
          <kbd>Enter</kbd> envia · <kbd>Shift + Enter</kbd> nova linha
        </p>
      </div>
    </form>
  );
}
