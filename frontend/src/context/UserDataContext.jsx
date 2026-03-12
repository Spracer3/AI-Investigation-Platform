import React, { useContext, useEffect, useState } from "react";
import { AuthDataContext } from "./AuthDataContext.jsx";
import axios from "axios";
import { useDispatch, useSelector } from "react-redux";
import { setUserData, setAuthLoading } from "../redux/userSlice.js";
import { caseAPI } from "../api/cases.js";

const UserDataContext = () => {
  const dispatch = useDispatch();
  const { serverUrl } = useContext(AuthDataContext);
  
  const getCurrentUser = async () => {
    try {
      const res = await axios.get(`${serverUrl}/api/user/current`, {
        withCredentials: true,
      });
      console.log("Current User Data:", res.data.user);
      dispatch(setUserData(res.data.user));

      if (res.data.user && res.data.user.email) {
        try {
          await caseAPI.syncUser(
            res.data.user.email,
            res.data.user.displayName || res.data.user.name || ""
          );
        } catch (syncError) {
          console.warn("User sync failed (may be normal if first login):", syncError);
        }
      }
    } catch (error) {
      console.error("Failed to fetch user data", error);
      dispatch(setUserData(null));
    } finally {
      dispatch(setAuthLoading(false));
    }
  };

  useEffect(() => {
    getCurrentUser();
  }, [dispatch, serverUrl]);
  
  return null;
};

export default UserDataContext;
