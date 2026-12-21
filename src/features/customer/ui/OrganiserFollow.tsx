import { useFollow } from '@/features/customer/hooks/useFollow';
import { FollowButton } from '@/features/customer/ui/FollowButton';
import { OrganiserCard } from '@/features/customer/ui/OrganiserCard';

type Props = { userId: string; vendorId: string; name: string };

/** The organiser card with Follow (behind ORGANISER_FOLLOW_ENABLED; the screen decides when). */
export function OrganiserFollow({ userId, vendorId, name }: Props) {
  const f = useFollow(userId, vendorId, name);
  return (
    <OrganiserCard
      name={name}
      follow={{
        following: f.following,
        note: f.note,
        button: (
          <FollowButton
            name={name}
            following={f.following}
            pending={f.pending}
            onPress={f.toggle}
          />
        ),
      }}
    />
  );
}
