/** Aplica el tema guardado antes de pintar la página (evita el parpadeo claro/oscuro). */
export const THEME_KEY = "labs-theme";
export const THEME_INIT = `try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark")document.documentElement.setAttribute("data-theme",t)}catch(e){}`;
