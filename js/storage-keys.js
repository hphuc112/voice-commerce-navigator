// Every key carries the vcn2_ prefix so v2 doesn't share logins or carts with
// the /v1/ demo, which runs on the same origin (same localStorage).
const STORAGE_KEYS = Object.freeze({
  users: "vcn2_users",
  currentUser: "vcn2_currentUser",
  returnUrl: "vcn2_returnUrl",
  cartItems: "vcn2_cartItems",
  lastOrder: "vcn2_lastOrder",
  voiceResume: "vcn2_voiceResume",
  voiceMuted: "vcn2_voiceMuted",
});
