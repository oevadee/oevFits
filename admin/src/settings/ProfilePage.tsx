import { Loading, Settings } from 'oev-design-system/web';
import { useState } from 'react';

import { deleteAccount, otherApps } from '../cloud/account';
import { ClosetLoading } from '../ui/ClosetLoading';
import { Failed } from '../ui/Problem';
import { useCloset } from '../closet';
import { loadSnapshot } from '../plan/cloudStore';
import { useProfile } from '../profile';
import { signOut, useSession } from '../session';
import { useLoad } from '../useLoad';
import { AccountCard, UsernameCard } from './AccountCard';
import { CategoriesCard } from './CategoriesCard';
import { DeleteAccountDialog } from './DeleteAccountDialog';
import { OccasionsCard, TasteCard, TodayCard } from './SettingsCards';

/** The phone's Profile and Settings on one page. Reminders, backup and the app icon need the phone. */
export function ProfilePage() {
  const { closet } = useCloset();
  const session = useSession();
  const { profile, account, failed, reload } = useProfile();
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
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">Your account</span>
          <h1>Profile and settings</h1>
        </div>
      </header>
      {profile === undefined || account === undefined ? (
        failed ? <Failed title="Your profile could not be loaded" onRetry={() => void reload()} /> : <Loading />
      ) : (
        <Settings
          profile={<><AccountCard /><UsernameCard /></>}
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
      )}
      {question && <DeleteAccountDialog others={question.others} onDelete={(everywhere) => void remove(everywhere)} onClose={() => setQuestion(null)} />}
    </div>
  );
}
