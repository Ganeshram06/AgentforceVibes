import { LightningElement, api, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import createTask from '@salesforce/apex/TaskCreatorController.createTask';

const DEFAULT_STATUS   = 'Not Started';
const DEFAULT_PRIORITY = 'Normal';

const STATUS_OPTIONS = [
    { label: 'Not Started', value: 'Not Started' },
    { label: 'In Progress', value: 'In Progress' },
    { label: 'Completed',   value: 'Completed'   },
    { label: 'Waiting on someone else', value: 'Waiting on someone else' },
    { label: 'Deferred',    value: 'Deferred'    }
];

const PRIORITY_OPTIONS = [
    { label: 'High',   value: 'High'   },
    { label: 'Normal', value: 'Normal' },
    { label: 'Low',    value: 'Low'    }
];

const EMPTY_FORM = () => ({
    subject:      '',
    status:       DEFAULT_STATUS,
    priority:     DEFAULT_PRIORITY,
    activityDate: '',
    whatId:       '',
    description:  ''
});

export default class TaskCreator extends LightningElement {

    // =========================================================================
    // PUBLIC API
    // =========================================================================

    /** Title shown in the card header. */
    @api cardTitle = 'Create Task';

    /**
     * Optional pre-populated WhatId (e.g. the current record page Id).
     * When set the Related To field is pre-filled and locked.
     */
    @api
    get relatedRecordId() {
        return this._relatedRecordId;
    }
    set relatedRecordId(value) {
        this._relatedRecordId = value;
        if (value) {
            this.formData = { ...this.formData, whatId: value };
        }
    }

    // =========================================================================
    // PRIVATE STATE
    // =========================================================================

    _relatedRecordId = '';

    @track formData = EMPTY_FORM();

    isSaving       = false;
    successMessage = '';
    errorMessage   = '';

    // =========================================================================
    // GETTERS
    // =========================================================================

    get statusOptions()   { return STATUS_OPTIONS; }
    get priorityOptions() { return PRIORITY_OPTIONS; }
    get saveLabel()       { return this.isSaving ? 'Saving...' : 'Save Task'; }

    get isRelatedLocked() {
        return !!this._relatedRecordId;
    }

    // =========================================================================
    // FIELD CHANGE HANDLER
    // =========================================================================

    handleFieldChange(event) {
        const { name, value } = event.target;
        this.formData = { ...this.formData, [name]: value };
        // Clear stale messages on user interaction
        this.errorMessage   = '';
        this.successMessage = '';
    }

    // =========================================================================
    // SAVE
    // =========================================================================

    async handleSave() {
        if (!this._validateForm()) return;

        this.isSaving      = true;
        this.errorMessage  = '';
        this.successMessage = '';

        try {
            const taskId = await createTask({
                subject:      this.formData.subject.trim(),
                status:       this.formData.status,
                priority:     this.formData.priority,
                activityDate: this.formData.activityDate || null,
                whatId:       this.formData.whatId       || null,
                description:  this.formData.description  || null
            });

            this.successMessage = `Task created successfully (Id: ${taskId})`;
            this._showToast('Success', 'Task created successfully.', 'success');
            this._resetForm();

            // Notify parent components
            this.dispatchEvent(new CustomEvent('taskcreated', {
                detail: { taskId },
                bubbles: true,
                composed: true
            }));

        } catch (error) {
            this.errorMessage = this._reduceError(error);
            this._showToast('Error', this.errorMessage, 'error');
        } finally {
            this.isSaving = false;
        }
    }

    // =========================================================================
    // CANCEL
    // =========================================================================

    handleCancel() {
        this._resetForm();
        this.dispatchEvent(new CustomEvent('cancel', { bubbles: true, composed: true }));
    }

    // =========================================================================
    // PRIVATE HELPERS
    // =========================================================================

    _validateForm() {
        // Trigger native HTML5 validation on all inputs / comboboxes
        const inputs = [
            ...this.template.querySelectorAll('lightning-input'),
            ...this.template.querySelectorAll('lightning-combobox'),
            ...this.template.querySelectorAll('lightning-textarea')
        ];

        let isValid = true;
        inputs.forEach(input => {
            if (!input.reportValidity()) {
                isValid = false;
            }
        });

        if (!isValid) {
            this.errorMessage = 'Please fill in all required fields.';
        }
        return isValid;
    }

    _resetForm() {
        this.formData = {
            ...EMPTY_FORM(),
            // Keep the locked WhatId if provided via @api
            whatId: this._relatedRecordId || ''
        };
        this.errorMessage   = '';
    }

    _showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    _reduceError(error) {
        if (typeof error === 'string') return error;
        return (
            error?.body?.message ??
            error?.message ??
            JSON.stringify(error)
        );
    }
}
