import { Settings } from 'oev-design-system/web';

import { Loading } from '../ui/Loading';
import { useCloset } from '../closet';
import { loadSnapshot } from '../plan/cloudStore';
import { useProfile } from '../profile';
import { signOut, useSession } from '../session';
import { useLoad } from '../useLoad';
import { AccountCard, UsernameCard } from './AccountCard';
import { CategoriesCard } from './CategoriesCard';
import { OccasionsCard, TasteCard, TodayCard } from './SettingsCards';

/** The phone's Profile and Settings on one page. Reminders, backup and the app icon need the phone. */
export function ProfilePage() {
  const { closet } = useCloset();
  const session = useSession();
  const { profile, account, failed, reload } = useProfile();
  // The whole outfit history, only needed here and by Today's planning.
  const history = useLoad(loadSnapshot);
  if (!closet) return <Loading />;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <span className="eyebrow">Your account</span>
          <h1>Profile and settings</h1>
        </div>
      </header>
      {profile === undefined || account === undefined ? (
        failed
          ? <p className="error">Couldn't load your profile. <button className="link" onClick={() => void reload()}>Retry</button></p>
          : <p className="muted">Loading…</p>
      ) : (
        <Settings
          profile={<><AccountCard /><UsernameCard /></>}
          account={{ email: session?.user.email ?? null, onSignOut: signOut }}
        >
          <TodayCard history={history} />
          <CategoriesCard />
          <OccasionsCard />
          <TasteCard history={history} />
        </Settings>
      )}
    </div>
  );
}
