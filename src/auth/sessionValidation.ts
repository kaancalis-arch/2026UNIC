type SessionIdentity = { access_token: string; user: { id: string } };
type Identity = { id: string };

// In-flight only: never cache a successful authorization or log a token.
// The profile and server-verified identity must both agree before the UI is authorized.
export function createSessionValidator<S extends SessionIdentity, U extends Identity, P extends Identity>(
  verifyUser: (accessToken: string) => Promise<U>,
  loadProfile: (userId: string) => Promise<P>,
) {
  type Result = { authUser: U; currentUser: P };
  const inFlight = new Map<string, Promise<Result>>();
  return (session: S): Promise<Result> => {
    const token = session.access_token;
    const expectedId = session.user.id;
    const existing = inFlight.get(token);
    if (existing) {
      return existing.then(result => {
        if (result.authUser.id !== expectedId) throw new Error('Session identity mismatch.');
        return result;
      });
    }

    const validation = Promise.all([
      verifyUser(token),
      loadProfile(expectedId),
    ]).then(([authUser, currentUser]) => {
      if (authUser.id !== expectedId || currentUser.id !== expectedId) {
        throw new Error('Session identity mismatch.');
      }
      return { authUser, currentUser };
    });

    inFlight.set(token, validation);
    const cleanup = () => {
      if (inFlight.get(token) === validation) inFlight.delete(token);
    };
    void validation.then(cleanup, cleanup);
    return validation;
  };
}
