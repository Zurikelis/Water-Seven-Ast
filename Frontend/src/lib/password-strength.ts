import { ZxcvbnFactory } from "@zxcvbn-ts/core"
import * as common from "@zxcvbn-ts/language-common"
import * as english from "@zxcvbn-ts/language-en"
import * as spanish from "@zxcvbn-ts/language-es-es"

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "@/lib/password-policy"

const estimator = new ZxcvbnFactory({
  translations: spanish.translations,
  graphs: common.adjacencyGraphs,
  dictionary: { ...common.dictionary, ...english.dictionary, ...spanish.dictionary },
})

export function getPasswordStrength(password: string) {
  if (!password) return { level: 0, label: "Sin contraseña", hint: `Usa al menos ${PASSWORD_MIN_LENGTH} caracteres.` }

  const result = estimator.check(password.slice(0, PASSWORD_MAX_LENGTH))
  const level = result.score === 0 || password.length < 8
    ? 1
    : password.length < PASSWORD_MIN_LENGTH || result.score <= 2
      ? 2
      : result.score === 3 ? 3 : 4
  const labels = ["Sin contraseña", "Muy débil", "Débil", "Fuerte", "Muy fuerte"]
  const hint = password.length < PASSWORD_MIN_LENGTH
    ? `Usa al menos ${PASSWORD_MIN_LENGTH} caracteres; llevas ${password.length}.`
    : result.feedback.warning || result.feedback.suggestions[0] || "Una frase larga y única ayuda a proteger tu cuenta."

  return { level, label: labels[level], hint }
}
