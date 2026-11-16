import { useChatContext, useUi } from '../../app/providers/contexts';
import { ChatView } from '../chat/ChatView';
import { ConfirmationDialog } from '../dialogs/ConfirmationDialog';
import { DisclaimerDialog } from '../dialogs/DisclaimerDialog';
import { EmergencyDialog } from '../dialogs/EmergencyDialog';
import { HelpDialog } from '../dialogs/HelpDialog';
import { PrivacyDialog } from '../dialogs/PrivacyDialog';
import { Header } from './Header';
import { MobileDrawer } from './MobileDrawer';
import { Sidebar } from './Sidebar';
import styles from './AppShell.module.css';

import { MESSAGE_INPUT_ID } from '../../app/ids';
import { useT } from '../../i18n';

export function AppShell() {
  const ui = useUi();
  const t = useT();
  const { serviceMode, persistent } = useChatContext();

  return (
    <div className={styles.shell}>
      <a href={`#${MESSAGE_INPUT_ID}`} className={styles.skipLink}>
        {t.shell.skipLink}
      </a>
      <MobileDrawer>
        <Sidebar />
      </MobileDrawer>
      <div className={styles.main}>
        <Header />
        <ChatView />
      </div>

      {ui.dialog === 'emergency' && <EmergencyDialog onClose={ui.closeDialog} />}
      {ui.dialog === 'privacy' && (
        <PrivacyDialog onClose={ui.closeDialog} serviceMode={serviceMode} persistent={persistent} />
      )}
      {ui.dialog === 'help' && (
        <HelpDialog
          onClose={ui.closeDialog}
          onOpenPrivacy={ui.openPrivacy}
          onOpenEmergency={ui.openEmergency}
        />
      )}
      {ui.dialog === 'disclaimer' && <DisclaimerDialog onClose={ui.closeDisclaimer} />}
      {ui.dialog === 'confirm' && ui.confirmRequest && (
        <ConfirmationDialog request={ui.confirmRequest} onClose={ui.closeDialog} />
      )}
    </div>
  );
}
