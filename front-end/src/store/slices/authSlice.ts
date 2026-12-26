import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { User } from '../../types/index';

interface AuthState {
  user: User | null;
  isLoggedIn: boolean;
  /** Guest role: no account, limited searches (services/guest.ts). */
  guestMode: boolean;
  hydrated: boolean;
  rememberedEmail: string;
  sessionGeneration: number;
}
const initialState: AuthState = {
  user: null,
  isLoggedIn: false,
  guestMode: false,
  hydrated: false,
  rememberedEmail: '',
  sessionGeneration: 0,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    hydrationFinished(state) {
      state.hydrated = true;
    },
    setRememberedEmail(state, a: PayloadAction<string>) { state.rememberedEmail = a.payload; },
    enterGuest(state) { state.guestMode = true; },
    loginSuccess(state, a: PayloadAction<User>) {
      state.user = a.payload;
      state.isLoggedIn = true;
      state.guestMode = false;
      state.sessionGeneration += 1;
      state.rememberedEmail = a.payload.email;
    },
    updateUserName(state, a: PayloadAction<string>) {
      if (state.user) {
        state.user.name = a.payload;
      }
    },
    logout(state) {
      state.user = null;
      state.isLoggedIn = false;
      state.guestMode = true;
      state.sessionGeneration += 1;
    },
  },
});
export const { enterGuest, loginSuccess, logout, hydrationFinished, updateUserName, setRememberedEmail } =
  authSlice.actions;
export default authSlice.reducer;
