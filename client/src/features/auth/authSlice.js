import { createSlice } from '@reduxjs/toolkit';

const initialState = {
  accessToken: null,
  user: null,
  expiresIn: 0,
  isAuthenticated: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuth(state, action) {
      const { accessToken, user, expiresIn } = action.payload;
      state.accessToken = accessToken;
      state.user = user;
      state.expiresIn = expiresIn;
      state.isAuthenticated = true;
    },
    clearAuth(state) {
      state.accessToken = null;
      state.user = null;
      state.expiresIn = 0;
      state.isAuthenticated = false;
    },
  },
});

export const { setAuth, clearAuth } = authSlice.actions;
export const selectAuth = (state) => state.auth;
export default authSlice.reducer;