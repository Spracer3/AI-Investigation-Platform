import {createSlice} from '@reduxjs/toolkit';

const initialState = {
  userData: null,
  authLoading: true,
}

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setUserData: (state, action) => {
      state.userData = action.payload;
    },
    setAuthLoading: (state, action) => {
      state.authLoading = action.payload;
    },
  },
})

export const {setUserData, setAuthLoading} = userSlice.actions;
export default userSlice.reducer;