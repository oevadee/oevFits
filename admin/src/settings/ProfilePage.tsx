import { Card, Loading, ProfileForm, Settings } from 'oev-design-system/web';
import { useState } from 'react';

import { deleteAccount, otherApps } from '../cloud/account';
import { ClosetLoading } from '../ui/ClosetLoading';
import { Failed } from '../ui/Problem';
import { useCloset } from '../closet';
import { loadSnapshot } from '../plan/cloudStore';
import { useProfile } from '../profile';
import { signOut, useSession } from '../session';
import { useLoad } from '../useLoad';
import { CategoriesCard } from './CategoriesCard';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { PersonCard } from './PersonCard';
import { OccasionsCard, TasteCard, TodayCard } from './SettingsCards';

/** The phone's Profile and Settings on one page. Reminders, backup and the app icon need the phone. */
export function ProfilePage() {
  const { closet } = useCloset();
  const session = useSession();
  const { me, profile, failed, reload, save } = useProfile();
  // The whole outfit history, only needed here and by Today's planning.
  const history = useLoad(loadSnapshot);
  const [isDeleting, setDeleting] = useState(false);
  const [notDeleted, setNotDeleted] = useState(false);
  /** Set while the question is open. */
  const [question, setQuestion] = useState<{ others: string[] | null } | null>(null);

  const askToDelete = async () => {
    setNotDeleted(false);
    setDeleting(true);
    setQuestion({ others: await otherApps() });
    setDeleting(false);
  };
  const remove = async (everywhere: boolean) => {
    setQuestion(null);
    setDeleting(true);
    if (await deleteAccount(everywhere)) return signOut(); // This page goes with it.
    setDeleting(false);
    setNotDeleted(true);
  };
  if (!closet) return <ClosetLoading />;

  return (
    <div className="page single">
      <header className="page-head">
        <h1>Profile and settings</h1>
      </header>
      {profile === undefined || me === undefined ? (
        failed ? <Failed title="Your profile could not be loaded" onRetry={() => void reload()} /> : <Loading />
      ) : (
        <div className="stack">
          <PersonCard me={me} />
          <Settings
            profile={<Card title="Profile"><ProfileForm name={me.name} username={me.username} onSave={save} /></Card>}
            account={{
              email: session?.user.email ?? null,
              onSignOut: signOut,
              onDelete: () => void askToDelete(),
              busy: isDeleting ? 'deleting' : null,
              problem: notDeleted ? 'Your account was not deleted. Check your connection and try again.' : null,
            }}
            version="oevFits web 0.1.0"
          >
            <TodayCard history={history} />
            <CategoriesCard />
            <OccasionsCard />
            <TasteCard history={history} />
          </Settings>
        </div>
      )}
      {question && <DeleteAccountDialog others={question.others} onDelete={(everywhere) => void remove(everywhere)} onClose={() => setQuestion(null)} />}
    </div>
  );
}
