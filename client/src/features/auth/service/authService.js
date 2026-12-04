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
    getMemoryFacts(){
        return httpClient.get('/auth/memory');
    },
    addMemoryFact(payload){
        return httpClient.post('/auth/memory', payload);
    },
    deleteMemoryFact(factId){
        return httpClient.delete(`/auth/memory/${factId}`);
    },
    clearMemoryFacts(){
        return httpClient.delete('/auth/memory');
    },
    refreshToken(payload){
        return httpClient.post('/auth/refresh',payload,{
            skipAuthRefresh:true,
        });
    }
}