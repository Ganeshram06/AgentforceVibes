import { createElement } from 'lwc';
import TaskCreator from 'c/taskCreator';
import createTask from '@salesforce/apex/TaskCreatorController.createTask';

jest.mock(
    '@salesforce/apex/TaskCreatorController.createTask',
    () => ({ default: jest.fn() }),
    { virtual: true }
);

function flushPromises() {
    return new Promise(resolve => setTimeout(resolve, 0));
}

function createComponent(props = {}) {
    const el = createElement('c-task-creator', { is: TaskCreator });
    Object.assign(el, props);
    document.body.appendChild(el);
    return el;
}

function setInputValue(el, dataId, value) {
    const input = el.shadowRoot.querySelector(`[data-id="${dataId}"]`);
    input.value = value;
    input.dispatchEvent(new CustomEvent('change', { detail: { value }, bubbles: true }));
}

afterEach(() => {
    while (document.body.firstChild) document.body.removeChild(document.body.firstChild);
    jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

describe('rendering', () => {
    it('renders the card with default title', () => {
        const el = createComponent();
        const card = el.shadowRoot.querySelector('lightning-card');
        expect(card).not.toBeNull();
        expect(card.title).toBe('Create Task');
    });

    it('accepts a custom cardTitle via @api', () => {
        const el = createComponent({ cardTitle: 'New Activity' });
        const card = el.shadowRoot.querySelector('lightning-card');
        expect(card.title).toBe('New Activity');
    });

    it('renders Subject, Status, Priority inputs', () => {
        const el = createComponent();
        expect(el.shadowRoot.querySelector('[data-id="input-subject"]')).not.toBeNull();
        expect(el.shadowRoot.querySelector('[data-id="input-status"]')).not.toBeNull();
        expect(el.shadowRoot.querySelector('[data-id="input-priority"]')).not.toBeNull();
    });

    it('pre-fills whatId when relatedRecordId is set', () => {
        const el = createComponent({ relatedRecordId: '0010000000TESTID' });
        const whatInput = el.shadowRoot.querySelector('[data-id="input-whatId"]');
        expect(whatInput.value).toBe('0010000000TESTID');
    });
});

// ---------------------------------------------------------------------------
// Save — happy path
// ---------------------------------------------------------------------------

describe('save', () => {
    it('calls createTask with correct params and shows success', async () => {
        createTask.mockResolvedValue('00T000000000001AAA');

        const el = createComponent();
        setInputValue(el, 'input-subject', 'Follow up with customer');

        const toastHandler = jest.fn();
        el.addEventListener('lightning__showtoast', toastHandler);

        el.shadowRoot.querySelector('[data-id="btn-save"]').click();
        await flushPromises();

        expect(createTask).toHaveBeenCalledWith(
            expect.objectContaining({ subject: 'Follow up with customer' })
        );
        const successEl = el.shadowRoot.querySelector('[data-id="success-message"]');
        expect(successEl).not.toBeNull();
    });

    it('dispatches taskcreated event with taskId after successful save', async () => {
        createTask.mockResolvedValue('00T000000000002AAA');
        const el = createComponent();
        setInputValue(el, 'input-subject', 'Send proposal');

        const handler = jest.fn();
        el.addEventListener('taskcreated', handler);

        el.shadowRoot.querySelector('[data-id="btn-save"]').click();
        await flushPromises();

        expect(handler).toHaveBeenCalledTimes(1);
        expect(handler.mock.calls[0][0].detail.taskId).toBe('00T000000000002AAA');
    });

    it('resets form after successful save', async () => {
        createTask.mockResolvedValue('00T000000000003AAA');
        const el = createComponent();
        setInputValue(el, 'input-subject', 'Call client');

        el.shadowRoot.querySelector('[data-id="btn-save"]').click();
        await flushPromises();

        const subjectInput = el.shadowRoot.querySelector('[data-id="input-subject"]');
        expect(subjectInput.value).toBe('');
    });
});

// ---------------------------------------------------------------------------
// Save — error path
// ---------------------------------------------------------------------------

describe('save error', () => {
    it('shows error message when createTask rejects', async () => {
        createTask.mockRejectedValue({ body: { message: 'Apex DML failure' } });
        const el = createComponent();
        setInputValue(el, 'input-subject', 'Broken task');

        el.shadowRoot.querySelector('[data-id="btn-save"]').click();
        await flushPromises();

        const errorEl = el.shadowRoot.querySelector('[data-id="error-message"]');
        expect(errorEl).not.toBeNull();
        expect(errorEl.textContent).toContain('Apex DML failure');
    });
});

// ---------------------------------------------------------------------------
// Cancel
// ---------------------------------------------------------------------------

describe('cancel', () => {
    it('resets the form and dispatches cancel event', async () => {
        const el = createComponent();
        setInputValue(el, 'input-subject', 'To be cancelled');

        const cancelHandler = jest.fn();
        el.addEventListener('cancel', cancelHandler);

        el.shadowRoot.querySelector('[data-id="btn-cancel"]').click();
        await flushPromises();

        const subjectInput = el.shadowRoot.querySelector('[data-id="input-subject"]');
        expect(subjectInput.value).toBe('');
        expect(cancelHandler).toHaveBeenCalledTimes(1);
    });
});

// ---------------------------------------------------------------------------
// Apex controller files
// ---------------------------------------------------------------------------

describe('apex controller companion', () => {
    it('createTask mock is wired correctly', () => {
        expect(typeof createTask).toBe('function');
    });
});
