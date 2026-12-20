import { defineStore } from 'pinia'
import { markRaw } from 'vue'

let _modalId = 0

function assignOriginFlipId(originElement, flipId) {
    if (!originElement || !flipId) return
    originElement.setAttribute('data-flip-id', flipId)
}

function clearOriginFlipId(originElement, flipId) {
    if (!originElement || !flipId) return
    if (originElement.getAttribute('data-flip-id') === flipId) {
        originElement.removeAttribute('data-flip-id')
    }
}

export const useModalStore = defineStore('modal', {
  
    state: () => ({
      stack: []
    }),

    getters: {
        hasModals: (state) => state.stack.length > 0,
        topModal: (state) => state.stack[state.stack.length - 1] || null
    },

    actions: {

        open(component, props = {}, size = '', originElement = null, originElementProps = null) {

            const id = ++_modalId

            const flipId = originElement ? `flip-animate-${id}` : null
            assignOriginFlipId(originElement, flipId)

            // Separar props del modal de props del componente
            const { absolute, noBackdrop, noStyle, noDismiss, noAutoFocus, noDrag, offset, position, hideOrigin, mobileScale, desktopScale, scale, consistentRadius, radiusIntensity, liquidAnimation, liquidAnimationEnergy, originWidth, ...componentProps } = props
            // Puente: liquidAnimation implica hideOrigin por default (refuerza la ilusión
            // "el botón es el que viaja"). Caller puede opt-out pasando hideOrigin:false explícito.
            const resolvedHideOrigin = hideOrigin !== undefined ? hideOrigin : (liquidAnimation === true ? true : undefined)
            const modalConfig = { absolute, noBackdrop, noStyle, noDismiss, noAutoFocus, noDrag, offset, position, hideOrigin: resolvedHideOrigin, mobileScale, desktopScale, consistentRadius, radiusIntensity, liquidAnimation, liquidAnimationEnergy, originWidth }

            this.stack.push({
                id,
                component: markRaw(component),
                props: componentProps,
                modalConfig,
                size,
                originElement,
                flipId,
                originElementProps,
            })

            return id
        },

        close(id) {
            const index = this.stack.findIndex(m => m.id === id)
            if(index !== -1) {
                // Marcar como cerrando en lugar de eliminar
                this.stack[index].closing = true
            }
        },

        removeModal(id) {
            const index = this.stack.findIndex(m => m.id === id)
            if(index !== -1) {
                const modal = this.stack[index]
                clearOriginFlipId(modal.originElement, modal.flipId)
                this.stack.splice(index, 1)
            }
        },

        closeTop() {
            if (this.stack.length > 0) {

                const modal = this.topModal
                clearOriginFlipId(modal.originElement, modal.flipId)
                this.stack.pop()

            }
        },

        closeAll() {
            this.stack.forEach(modal => {
                modal.closing = true
            })
        }
    }
  
})