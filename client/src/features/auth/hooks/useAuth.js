import { useEffect } from "react";
import { useForm } from "react-hook-form";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router";
import {
  clearAuthError,
  register as registerThunk,
  login as loginThunk,
} from "../state/authSlice";

export let useAuth = () => {
  let navigate = useNavigate();
  let dispatch = useDispatch();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm();
  const {loading,error} = useSelector((state) => state.auth);

  useEffect(() => {
    return () => {
      dispatch(clearAuthError());
    };
  }, [dispatch]);

  const onRegisterSubmit = async (data) => {
    const result = await dispatch(registerThunk(data));
    if(registerThunk.fulfilled.match(result)){
      navigate("/chat");
    }
  };

  const onLoginSubmit = async (data) => {
    const result = await dispatch(loginThunk(data));
    if(loginThunk.fulfilled.match(result)){
      navigate("/chat");
    }
  };

  return {
    register,
    handleSubmit,
    onRegisterSubmit,
    onLoginSubmit,
    navigate,
    errors,
    loading,
    error
  };
};
