export const PASSWORD_MIN=8;
export const PASSWORD_MAX=72;
// ASCII character categories match the approved display rules. Limit UTF-8
// bytes as well as characters to avoid bcrypt truncation at the provider.
export function passwordChecks(value:string){
 return [value.length>=PASSWORD_MIN,/[A-Z]/.test(value),/[a-z]/.test(value),/[0-9]/.test(value),/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?`~]/.test(value)];
}
export function passwordWithinLimit(value:string){
 return new TextEncoder().encode(value).length<=PASSWORD_MAX;
}
export function passwordValid(value:string){
 return passwordWithinLimit(value)&&passwordChecks(value).every(Boolean);
}
