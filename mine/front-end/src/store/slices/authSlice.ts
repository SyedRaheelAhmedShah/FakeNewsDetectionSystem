import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User } from '../../types/index';

interface AuthState {
  user: User | null;
  isLoggedIn: boolean;
  hydrated: boolean;
}
const initialState: AuthState = {
  user: null,
  isLoggedIn: false,
  hydrated: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    hydrationFinished(state) {
      state.hydrated = true;
    },
    loginSuccess(state, a: PayloadAction<User>) {
      state.user = a.payload;
      state.isLoggedIn = true;
    },
    updateUserName(state, a: PayloadAction<string>) {
      if (state.user) {
        state.user.name = a.payload;
      }
    },
    logout(state) {
      state.user = null;
      state.isLoggedIn = false;
    },
  },
});
export const { loginSuccess, logout, hydrationFinished, updateUserName } =
  authSlice.actions;
export default authSlice.reducer;
