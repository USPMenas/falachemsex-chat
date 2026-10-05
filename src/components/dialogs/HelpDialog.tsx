import { HelpCircle } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import { PROFILE_OPTIONS } from '../../data/profiles';
import buttons from '../common/Button.module.css';
import styles from './dialogs.module.css';

interface HelpDialogProps {
  onClose: () => void;
  onOpenPrivacy: () => void;
  onOpenEmergency: () => void;
}

/** "Como usar": guia curto da plataforma, aberto pelo botão (?) do cabeçalho. */
export function HelpDialog({ onClose, onOpenPrivacy, onOpenEmergency }: HelpDialogProps) {
  return (
    <Dialog
      title="Como usar o FalaChemsex Chat"
      onClose={onClose}
      icon={<HelpCircle size={20} strokeWidth={2.2} />}
    >
      <p className={styles.infoNote}>
        Este chatbot oferece informação educativa sobre chemsex, substâncias, interações, redução de
        danos e prevenção. Ele não substitui avaliação ou atendimento profissional e não é um
        serviço de emergência.
      </p>

      <ol className={styles.steps}>
        <li>
          <strong>Escolha como quer conversar.</strong>
          <ul>
            {PROFILE_OPTIONS.map((option) => (
              <li key={option.value}>
                <strong>{option.label}:</strong> {option.description.toLowerCase()}
              </li>
            ))}
          </ul>
          O perfil vale para a conversa inteira. Para trocar, comece uma{' '}
          <strong>Nova conversa</strong>.
        </li>
        <li>
          <strong>Escreva sua pergunta</strong> no campo da parte de baixo e pressione Enter (Shift
          + Enter quebra a linha). Você não precisa se identificar.
        </li>
        <li>
          <strong>Leia a resposta.</strong> Em cada resposta você pode ver as fontes consultadas,
          copiar o texto e dizer se ela foi útil. Use <strong>Parar</strong> para interromper uma
          resposta em andamento.
        </li>
        <li>
          <strong>Volte às suas conversas</strong> pela barra lateral (no celular, pelo menu ☰). Lá
          você também pode renomear ou excluir conversas.
        </li>
        <li>
          <strong>Ajuste a leitura</strong> no botão Aa: tamanho do texto, tema claro ou escuro e
          alto contraste.
        </li>
      </ol>

      <p className={styles.dangerNote}>
        Em uma situação de risco, use o botão <strong>Preciso de ajuda urgente</strong> ou ligue 192
        (SAMU).
      </p>

      <div className={styles.actions}>
        <button type="button" className={buttons.secondary} onClick={onOpenPrivacy}>
          Privacidade
        </button>
        <button type="button" className={buttons.danger} onClick={onOpenEmergency}>
          Contatos de urgência
        </button>
        <button type="button" className={buttons.primary} onClick={onClose}>
          Entendi
        </button>
      </div>
    </Dialog>
  );
}
