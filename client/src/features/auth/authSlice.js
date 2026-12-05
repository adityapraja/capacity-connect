import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  accessToken: null,
  user: null,
  expiresIn: 0,
  isAuthenticated: false,
  isBootstrapping: false,
  sessionExpired: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    startBootstrap(state) {
      state.isBootstrapping = true;
    },
    finishBootstrap(state) {
      state.isBootstrapping = false;
    },
    setAuth(state, action) {
      const { accessToken, user, expiresIn } = action.payload;
      state.accessToken = accessToken;
      state.user = user;
      state.expiresIn = expiresIn;
      state.isAuthenticated = true;
      state.isBootstrapping = false;
      state.sessionExpired = false;
    },
    clearAuth(state, action) {
      state.accessToken = null;
      state.user = null;
      state.expiresIn = 0;
      state.isAuthenticated = false;
      state.isBootstrapping = false;
      state.sessionExpired = Boolean(action?.payload?.expired);
    },
    clearSessionExpired(state) {
      state.sessionExpired = false;
    },
  },
});

export const { startBootstrap, finishBootstrap, setAuth, clearAuth, clearSessionExpired } =
  authSlice.actions;
export const selectAuth = state => state.auth;
export default authSlice.reducer;
