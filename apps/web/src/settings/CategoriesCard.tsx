import { CATEGORY_GROUPS, categoriesFrom, enabledCategories, ownedNote } from '@oevfits/core/profile/categoryRules';
import { existingCategory, NAME_MAX, NAME_MIN, RESULT_WORDS, STATUS_WORDS } from '@oevfits/core/profile/requests/rules';
import { CATEGORY_INFO } from '@oevfits/core/wardrobe/categories';
import { CATEGORIES, type Category } from '@oevfits/core/wardrobe/types';
import { Button, Card, Chip, Row, Rows, Switch, TextField } from 'oev-design-system/web';
import { type FormEvent, useState } from 'react';

import { fetchMyRequests, requestCategory } from '../cloud/requests';
import { useEnabledCategories, useOwnedCounts, useProfile } from '../profile';
import { Problem } from '../ui/Problem';
import { useLoad } from '../useLoad';

/** Which kinds of clothes can be added, and asking for one that is missing. */
export function CategoriesCard() {
  const { change } = useProfile();
  const enabled = useEnabledCategories();
  const owned = useOwnedCounts();
  const [failed, setFailed] = useState(false);

  const toggle = (category: Category, on: boolean) => {
    setFailed(false);
    change(({ categories }) => {
      const now = enabledCategories(categoriesFrom(categories), owned.keys()).filter((other) => other !== category);
      // Ones that only a newer app knows stay on.
      const unknown = Array.isArray(categories) ? categories.filter((value) => !CATEGORIES.includes(value)) : [];
      return { categories: [...CATEGORIES.filter((other) => now.includes(other) || (on && other === category)), ...unknown] };
    }).catch(() => setFailed(true));
  };

  return (
    <Card title="Categories">
      <p className="muted small">The kinds of clothes you add. Switching one off keeps the clothes you have in it.</p>
      {failed && <Problem text="That was not saved. Check your connection and try again." />}
      <div className="category-groups">
        {CATEGORY_GROUPS.map(({ title, slots }) => (
          <div key={title}>
            <h3 className="label">{title}</h3>
            {CATEGORIES.filter((category) => slots.includes(CATEGORY_INFO[category].slot)).map((category) => {
              const on = enabled.includes(category);
              return (
                <Switch key={category} label={CATEGORY_INFO[category].label} note={ownedNote(owned.get(category) ?? 0, on)} value={on}
                  onChange={(next) => toggle(category, next)} />
              );
            })}
          </div>
        ))}
      </div>
      <SuggestCategory />
    </Card>
  );
}

function SuggestCategory() {
  const { data: mine, error, reload } = useLoad(fetchMyRequests);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; problem: boolean } | null>(null);
  const name = typed.trim();
  const already = existingCategory(name);
  const tooShort = name.length < NAME_MIN;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy || tooShort || already) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await requestCategory(name);
      if (result === 'sent') {
        setTyped('');
        setMessage({ text: `“${name}” was sent. You see the answer here.`, problem: false });
        reload();
      } else setMessage({ text: RESULT_WORDS[result], problem: true });
    } catch {
      setMessage({ text: 'That didn’t send. Try again in a moment.', problem: true });
    }
    setBusy(false);
  };
  const shown = already ? { text: `${already} is here already. Switch it on above.`, problem: false } : message;

  return (
    <form className="stack-s suggest" onSubmit={submit}>
      <h3>Missing something?</h3>
      <div className="input-row">
        <TextField className="grow" aria-label="Category to suggest" placeholder="Suggest a category" value={typed} maxLength={NAME_MAX} autoCapitalize="sentences" autoCorrect="on" spellCheck
          onChangeText={(text) => { setTyped(text); setMessage(null); }} />
        <Button type="submit" variant="secondary" label="Send" loading={busy} disabled={tooShort || !!already} />
      </div>
      {shown && <p className={shown.problem ? 'oev-error' : 'small muted'} role={shown.problem ? 'alert' : 'status'}>{shown.text}</p>}
      {error && !mine && <Problem text="What you asked for before could not be loaded." onRetry={reload} />}
      <Rows label="What you asked for">
        {mine?.map((request) => (
          <Row key={request.id} title={request.name}><Chip label={STATUS_WORDS[request.status]} selected={request.status === 'approved'} /></Row>
        ))}
      </Rows>
    </form>
  );
}
