import { httpClient } from "../../../shared/service/httpClient";

export const authService = {
    register(payload){
        return httpClient.post('/auth/register',payload)
    },
    login(payload){
        return httpClient.post('/auth/login',payload)
    },
    logout(payload = {}){
        return httpClient.post('/auth/logout',payload);
    },
    logoutAll(){
        return httpClient.post('/auth/logout-all');
    },
    getProfile(){
        return httpClient.get('/auth/profile');
    },
    revokeSession(sessionId){
        return httpClient.delete(`/auth/sessions/${sessionId}`);
    },
    refreshToken(payload){
        return httpClient.post('/auth/refresh',payload,{
            skipAuthRefresh:true,
        });
    }
}