import * as Select from '@radix-ui/react-select';
import { CaretDown, Check } from '@phosphor-icons/react';
import { ROLE_ORDER, USERS, type RoleId } from '../../lib/authority';
import { Z_INDEX } from '../../lib/layers';
import { cn } from '../../lib/cn';
import { useDemoStore } from '../../store/useDemoStore';
import { useToast } from '../../store/useToast';

export function RoleSwitcher() {
  const { roleId, setRoleId } = useDemoStore();
  const { toast } = useToast();
  const current = USERS[roleId];

  const handleChange = (value: string) => {
    const nextRole = value as RoleId;
    if (nextRole === roleId) return;
    setRoleId(nextRole);
    toast(`Now acting as ${USERS[nextRole].name}.`, 'info');
  };

  return (
    <div className="flex min-w-0 items-center gap-2">
      <span className="hidden text-meta font-medium text-ink-muted md:block">Acting as</span>
      <Select.Root value={roleId} onValueChange={handleChange}>
        <Select.Trigger
          aria-label={`Acting as ${current.name}, ${current.title}. Change role`}
          className="press flex h-9 min-w-0 max-w-[15rem] items-center gap-2 rounded-control border border-line-strong bg-panel pl-1.5 pr-2 text-left outline-none hover:bg-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[state=open]:bg-hover sm:max-w-none"
        >
          <span
            aria-hidden="true"
            className="grid size-6 shrink-0 place-items-center rounded-control bg-accent-soft font-mono text-meta font-semibold leading-none text-accent"
          >
            {current.initials}
          </span>
          <span className="hidden min-w-0 flex-col sm:flex">
            <span className="truncate text-meta font-semibold leading-4 text-ink">{current.name}</span>
            <span className="truncate text-meta leading-4 text-ink-muted">{current.title}</span>
          </span>
          <Select.Icon asChild>
            <CaretDown size={12} weight="bold" aria-hidden="true" className="ml-0.5 shrink-0 text-ink-muted" />
          </Select.Icon>
        </Select.Trigger>

        <Select.Portal>
          <Select.Content
            position="popper"
            sideOffset={8}
            align="end"
            collisionPadding={12}
            className="select-content w-[min(23rem,calc(100vw-1.5rem))]"
            style={{ zIndex: Z_INDEX.modal }}
          >
            <Select.Viewport className="p-1.5">
              <Select.Group>
                <Select.Label className="px-2.5 pb-1 pt-1.5 text-meta font-medium text-ink-muted">
                  Switch role
                </Select.Label>
                {ROLE_ORDER.map((role) => {
                  const user = USERS[role];
                  const selected = role === roleId;
                  return (
                    <Select.Item
                      key={role}
                      value={role}
                      className={cn('select-item', selected && 'bg-accent-soft')}
                    >
                      <span
                        aria-hidden="true"
                        className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-control bg-inset font-mono text-meta font-medium leading-none text-ink-soft"
                      >
                        {user.initials}
                      </span>
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <Select.ItemText>
                          <span className="block text-small font-medium leading-5 text-ink">{user.name}</span>
                        </Select.ItemText>
                        <span className="text-meta leading-4 text-ink-soft">{user.title}</span>
                        <span className="mt-0.5 text-meta leading-[1.45] text-ink-muted">{user.authoritySummary}</span>
                      </span>
                      <Select.ItemIndicator className="absolute right-2.5 top-2.5 text-accent">
                        <Check size={15} weight="bold" aria-hidden="true" />
                      </Select.ItemIndicator>
                    </Select.Item>
                  );
                })}
              </Select.Group>
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
