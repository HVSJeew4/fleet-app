import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { UserRole } from '@/lib/db';
import { strings } from '@/lib/strings';

import type { UserRow } from '../queries';
import { assignableRoles, mayManage } from '../schema';
import { UserControls } from './user-controls';

/** Everyone the caller may see, with controls where they may act. Change 010 / T9. */
export function UsersTable({
  users,
  caller,
}: {
  users: UserRow[];
  caller: { id: string; role: UserRole };
}) {
  const c = strings.users.columns;
  const roles = assignableRoles(caller.role);
  return (
    <Table data-testid="users-table">
      <TableHeader>
        <TableRow>
          <TableHead>{c.name}</TableHead>
          <TableHead>{c.email}</TableHead>
          <TableHead>{c.phone}</TableHead>
          <TableHead>{c.role}</TableHead>
          <TableHead>{c.status}</TableHead>
          <TableHead className="text-right">{c.actions}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {users.map((u) => (
          <TableRow
            key={u.id}
            data-email={u.email}
            data-role={u.role}
            data-active={u.isActive}
          >
            <TableCell className="font-medium">
              {u.fullName}
              {u.id === caller.id ? (
                <span className="ml-2 text-xs text-muted-foreground">
                  ({strings.users.you})
                </span>
              ) : null}
            </TableCell>
            <TableCell>{u.email}</TableCell>
            <TableCell>{u.phone ?? '—'}</TableCell>
            <TableCell>{strings.roles[u.role]}</TableCell>
            <TableCell>
              <Badge variant={u.isActive ? 'secondary' : 'outline'}>
                {u.isActive ? strings.users.active : strings.users.inactive}
              </Badge>
            </TableCell>
            <TableCell className="text-right">
              {mayManage(caller, u) ? (
                <UserControls
                  id={u.id}
                  name={u.fullName}
                  role={u.role}
                  isActive={u.isActive}
                  roles={roles}
                />
              ) : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
