import { Check, Lock } from 'lucide-react';
import { Dialog } from '../common/Dialog';
import type { ChatService } from '../../types/api';
import buttons from '../common/Button.module.css';
import styles from './dialogs.module.css';

interface PrivacyDialogProps {
  onClose: () => void;
  serviceMode: ChatService['mode'];
  /** Falso quando o navegador não permite salvar (o histórico só dura até fechar a aba). */
  persistent: boolean;
}

const SENDING_TEXT: Record<ChatService['mode'], string> = {
  mock: 'Nesta versão de demonstração, nenhuma pergunta é enviada a um servidor. As respostas são simuladas no próprio navegador.',
  api: 'Suas perguntas, o perfil escolhido e um trecho recente da conversa são enviados ao servidor do FalaChemsex Chat e, a partir dele, ao provedor de modelos de linguagem (OpenAI) para gerar a resposta.',
  direct:
    'Modo de desenvolvimento local: suas perguntas, o perfil escolhido e um trecho recente da conversa são enviados diretamente à API da OpenAI para gerar a resposta.',
};

const RETENTION_TEXT: Record<ChatService['mode'], string> = {
  mock: 'Quando o chat for integrado ao sistema de respostas (RAG), as perguntas passarão a ser enviadas à API para processamento. Esta página vai informar com transparência quais dados são enviados, por quanto tempo são mantidos e com qual finalidade.',
  api: 'O servidor não guarda as conversas. Ele registra apenas dados técnicos de funcionamento (tempo de resposta, nível de segurança, trechos do material consultados), sem o texto das mensagens, sem o identificador da conversa e sem endereço IP. O pedido ao provedor de modelos é feito com a opção de não armazenar a conversa; o provedor segue a sua própria política de uso. Os registros técnicos existem só para a demonstração do projeto e serão apagados depois dela.',
  direct:
    'Este modo é apenas para testes da equipe. Os dados seguem a política de uso da API da OpenAI. Não use informações pessoais reais.',
};

export function PrivacyDialog({ onClose, serviceMode, persistent }: PrivacyDialogProps) {
  const items = [
    'Não é necessário criar conta.',
    'Não pedimos nome, e-mail ou qualquer dado de identificação.',
    persistent
      ? 'O histórico fica salvo somente neste navegador, neste dispositivo.'
      : 'Este navegador não permite salvar dados: o histórico será perdido ao fechar ou recarregar a página.',
    'Você pode excluir uma conversa ou todas elas a qualquer momento.',
    'Limpar os dados do navegador, trocar de dispositivo ou usar uma janela anônima remove o histórico.',
    SENDING_TEXT[serviceMode],
  ];

  return (
    <Dialog
      title="Privacidade e anonimato"
      onClose={onClose}
      icon={<Lock size={19} strokeWidth={2.2} />}
    >
      <ul className={styles.checklist}>
        {items.map((item) => (
          <li key={item}>
            <Check aria-hidden="true" size={18} strokeWidth={2.6} />
            <span>{item}</span>
          </li>
        ))}
      </ul>
      <p className={styles.infoNote}>{RETENTION_TEXT[serviceMode]}</p>
      <div className={styles.actions}>
        <button type="button" className={buttons.primary} onClick={onClose}>
          Entendi
        </button>
      </div>
    </Dialog>
  );
}
