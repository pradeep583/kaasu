// Inside the phone app a "session" only records who is signed in. Nothing crosses a network, so there is
// nothing to sign: anyone who could forge it can already read the database on the same phone.
export default {
  sign: (payload: { sub: string }) => `device.${payload.sub}`,
  verify: (token: string) => {
    if (!token.startsWith("device.")) throw new Error("Not a session");
    return { sub: token.slice("device.".length) };
  },
};
