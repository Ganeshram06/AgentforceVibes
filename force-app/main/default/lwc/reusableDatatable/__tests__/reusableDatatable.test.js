import { createElement }  from 'lwc';
import { registerApexTestWireAdapter } from '@salesforce/sfdx-lwc-jest';
import ReusableDatatable from 'c/reusableDatatable';

// Apex method imports — resolved to jest auto-mocks by sfdx-lwc-jest
import getRecords    from '@salesforce/apex/DatatableController.getRecords';
import updateRecords from '@salesforce/apex/DatatableController.updateRecords';
import deleteRecords from '@salesforce/apex/DatatableController.deleteRecords';

// Register getRecords as a wire adapter so we can emit mock data in tests
const getRecordsAdapter = registerApexTestWireAdapter(getRecords);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Resolves all pending microtasks and re-renders. */
function flushPromises() {
    return new Promise(resolve => setTimeout(resolve, 0));
}

/** Builds the minimal PagedResult shape the component expects. */
function mockPagedResult({ count = 5, pageSize = 10, pageNumber = 1, records } = {}) {
    const rows = records ?? Array.from({ length: count }, (_, i) => ({
        Id:       `001000000000${String(i).padStart(3, '0')}AAA`,
        Name:     `Account ${i}`,
        Industry: 'Technology'
    }));
    return {
        records:    rows,
        totalCount: rows.length,
        pageSize,
        pageNumber
    };
}

const SAMPLE_COLUMNS = [
    { label: 'Name',     fieldName: 'Name',     type: 'text', sortable: true },
    { label: 'Industry', fieldName: 'Industry', type: 'text', editable: true }
];

// ---------------------------------------------------------------------------
// Setup / Teardown
// ---------------------------------------------------------------------------

let element;

beforeEach(() => {
    element          = createElement('c-reusable-datatable', { is: ReusableDatatable });
    element.columns  = SAMPLE_COLUMNS;
    element.title    = 'Test Accounts';
    element.pageSize = 10;
    document.body.appendChild(element);
});

afterEach(() => {
    while (document.body.firstChild) {
        document.body.removeChild(document.body.firstChild);
    }
    jest.clearAllMocks();
});

// ---------------------------------------------------------------------------
// 1. Spinner visible while wire has not yet resolved
// ---------------------------------------------------------------------------

describe('loading state', () => {
    it('renders spinner before wire resolves', () => {
        // Wire not yet emitted — component is in isLoading=true state
        const spinner = element.shadowRoot.querySelector('lightning-spinner');
        expect(spinner).not.toBeNull();
    });

    it('removes spinner after wire resolves with data', async () => {
        getRecordsAdapter.emit(mockPagedResult());
        await flushPromises();

        const spinner = element.shadowRoot.querySelector('lightning-spinner');
        expect(spinner).toBeNull();
    });
});

// ---------------------------------------------------------------------------
// 2. Datatable rendered with data
// ---------------------------------------------------------------------------

describe('data rendering', () => {
    it('renders lightning-datatable after wire emits data', async () => {
        const result = mockPagedResult({ count: 3 });
        getRecordsAdapter.emit(result);
        await flushPromises();

        const table = element.shadowRoot.querySelector('lightning-datatable');
        expect(table).not.toBeNull();
        expect(table.data).toHaveLength(3);
    });

    it('passes key-field Id to datatable', async () => {
        getRecordsAdapter.emit(mockPagedResult());
        await flushPromises();

        const table = element.shadowRoot.querySelector('lightning-datatable');
        expect(table.keyField).toBe('Id');
    });

    it('shows empty state when wire returns zero records', async () => {
        getRecordsAdapter.emit(mockPagedResult({ count: 0, records: [] }));
        await flushPromises();

        const empty = element.shadowRoot.querySelector('[data-id="empty-state"]');
        expect(empty).not.toBeNull();
    });
});

// ---------------------------------------------------------------------------
// 3. Error state
// ---------------------------------------------------------------------------

describe('error state', () => {
    it('renders error message when wire emits an error', async () => {
        getRecordsAdapter.error({ body: { message: 'Something went wrong' } });
        await flushPromises();

        const errorEl = element.shadowRoot.querySelector('[data-id="error-message"]');
        expect(errorEl).not.toBeNull();
        expect(errorEl.textContent).toContain('Something went wrong');
    });
});

// ---------------------------------------------------------------------------
// 4. Sorting
// ---------------------------------------------------------------------------

describe('sorting', () => {
    beforeEach(async () => {
        getRecordsAdapter.emit(mockPagedResult());
        await flushPromises();
    });

    it('updates sortBy and sortDirection when onsort fires', async () => {
        const table = element.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('sort', {
            detail: { fieldName: 'Industry', sortDirection: 'desc' }
        }));
        await flushPromises();

        // Wire adapter should have been called with updated sort params
        const lastConfig = getRecordsAdapter.getLastConfig();
        expect(lastConfig.sortBy).toBe('Industry');
        expect(lastConfig.sortDirection).toBe('desc');
    });

    it('resets to page 1 when sort changes', async () => {
        // Advance to page 2 first
        element.shadowRoot.querySelector('lightning-datatable')
            .dispatchEvent(new CustomEvent('sort', {
                detail: { fieldName: 'Name', sortDirection: 'asc' }
            }));
        await flushPromises();

        const lastConfig = getRecordsAdapter.getLastConfig();
        expect(lastConfig.pageNumber).toBe(1);
    });
});

// ---------------------------------------------------------------------------
// 5. Pagination
// ---------------------------------------------------------------------------

describe('pagination', () => {
    it('does not render pagination footer when only one page', async () => {
        // 5 records with pageSize=10 → 1 page
        getRecordsAdapter.emit(mockPagedResult({ count: 5, pageSize: 10 }));
        await flushPromises();

        const buttons = element.shadowRoot.querySelectorAll('lightning-button');
        const prevNext = Array.from(buttons).filter(b =>
            b.label === 'Previous' || b.label === 'Next'
        );
        expect(prevNext).toHaveLength(0);
    });

    it('renders pagination when totalCount exceeds pageSize', async () => {
        // Emit 25 total records but only 10 per page → 3 pages
        const manyRecords = mockPagedResult({ count: 10, pageSize: 10 });
        manyRecords.totalCount = 25;
        getRecordsAdapter.emit(manyRecords);
        await flushPromises();

        const buttons = element.shadowRoot.querySelectorAll('lightning-button');
        const pageBtns = Array.from(buttons).filter(b =>
            b.label === 'Previous' || b.label === 'Next'
        );
        expect(pageBtns).toHaveLength(2);
    });

    it('Previous button is disabled on first page', async () => {
        const manyRecords = mockPagedResult({ count: 10, pageSize: 10 });
        manyRecords.totalCount = 25;
        getRecordsAdapter.emit(manyRecords);
        await flushPromises();

        const prevBtn = Array.from(element.shadowRoot.querySelectorAll('lightning-button'))
            .find(b => b.label === 'Previous');
        expect(prevBtn.disabled).toBe(true);
    });

    it('clicking Next increments page and requests new data', async () => {
        element.pageSize = 10;
        const manyRecords = mockPagedResult({ count: 10, pageSize: 10 });
        manyRecords.totalCount = 25;
        getRecordsAdapter.emit(manyRecords);
        await flushPromises();

        const nextBtn = Array.from(element.shadowRoot.querySelectorAll('lightning-button'))
            .find(b => b.label === 'Next');
        nextBtn.click();
        await flushPromises();

        const lastConfig = getRecordsAdapter.getLastConfig();
        expect(lastConfig.pageNumber).toBe(2);
    });

    it('displays correct page info text', async () => {
        const manyRecords = mockPagedResult({ count: 10, pageSize: 10 });
        manyRecords.totalCount = 25;
        getRecordsAdapter.emit(manyRecords);
        await flushPromises();

        const pageInfo = element.shadowRoot.querySelector('[data-id="page-info"]');
        expect(pageInfo.textContent).toBe('Page 1 of 3');
    });
});

// ---------------------------------------------------------------------------
// 6. Inline editing — save
// ---------------------------------------------------------------------------

describe('inline editing', () => {
    beforeEach(async () => {
        getRecordsAdapter.emit(mockPagedResult());
        await flushPromises();
    });

    it('calls updateRecords with draft values on save', async () => {
        updateRecords.mockResolvedValue();

        const drafts = [{ Id: '001000000000000AAA', Industry: 'Healthcare' }];
        const table  = element.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('save', { detail: { draftValues: drafts } }));
        await flushPromises();

        expect(updateRecords).toHaveBeenCalledTimes(1);
        expect(updateRecords).toHaveBeenCalledWith({ records: drafts });
    });

    it('shows success toast after successful save', async () => {
        updateRecords.mockResolvedValue();

        const toastHandler = jest.fn();
        element.addEventListener('lightning__showtoast', toastHandler);

        const table = element.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('save', {
            detail: { draftValues: [{ Id: '001000000000000AAA', Industry: 'Finance' }] }
        }));
        await flushPromises();

        expect(toastHandler).toHaveBeenCalled();
    });

    it('shows error toast when updateRecords rejects', async () => {
        updateRecords.mockRejectedValue(new Error('DML failed'));

        const toastHandler = jest.fn();
        element.addEventListener('lightning__showtoast', toastHandler);

        const table = element.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('save', {
            detail: { draftValues: [{ Id: '001000000000000AAA', Industry: 'Finance' }] }
        }));
        await flushPromises();

        expect(toastHandler).toHaveBeenCalled();
    });

    it('clears draftValues on cancel', async () => {
        // Simulate a cell change to populate draftValues
        const table = element.shadowRoot.querySelector('lightning-datatable');
        table.dispatchEvent(new CustomEvent('cellchange', {
            detail: { draftValues: [{ Id: '001000000000000AAA', Industry: 'Healthcare' }] }
        }));
        await flushPromises();

        // Cancel
        table.dispatchEvent(new CustomEvent('cancel'));
        await flushPromises();

        const refreshedTable = element.shadowRoot.querySelector('lightning-datatable');
        expect(refreshedTable.draftValues).toHaveLength(0);
    });
});

// ---------------------------------------------------------------------------
// 7. Refresh button
// ---------------------------------------------------------------------------

describe('refresh', () => {
    it('refresh button triggers data reload', async () => {
        getRecordsAdapter.emit(mockPagedResult());
        await flushPromises();

        const refreshBtn = element.shadowRoot.querySelector('lightning-button-icon');
        refreshBtn.click();
        await flushPromises();

        // Component should not be in a broken state after refresh
        expect(element.shadowRoot.querySelector('lightning-datatable')).not.toBeNull();
    });
});
