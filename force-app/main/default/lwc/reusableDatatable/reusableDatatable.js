import { LightningElement, api, wire, track } from 'lwc';
import { refreshApex } from '@salesforce/apex';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import { NavigationMixin } from 'lightning/navigation';
import getRecords    from '@salesforce/apex/DatatableController.getRecords';
import updateRecords from '@salesforce/apex/DatatableController.updateRecords';
import deleteRecords from '@salesforce/apex/DatatableController.deleteRecords';

const ROW_ACTIONS = [
    { label: 'View',   name: 'view'   },
    { label: 'Edit',   name: 'edit'   },
    { label: 'Delete', name: 'delete' }
];

export default class ReusableDatatable extends NavigationMixin(LightningElement) {

    // =========================================================================
    // PUBLIC API
    // =========================================================================

    /** Column definitions — passed in by the parent component or App Builder. */
    @api columns = [];

    /** Display name shown in the card header. */
    @api title = 'Records';

    /** Records per page (1–200). */
    @api pageSize = 10;

    /** Whether to show the row-number column. */
    @api showRowNumbers = false;

    /**
     * Reactive search term — when the parent updates this property the wire
     * adapter automatically re-fetches and resets to page 1.
     */
    @api
    get searchTerm() {
        return this._searchTerm;
    }
    set searchTerm(value) {
        this._searchTerm  = value;
        this._pageNumber  = 1;   // reset to page 1 on new search
    }

    // =========================================================================
    // PRIVATE STATE
    // =========================================================================

    _searchTerm   = '';
    _pageNumber   = 1;

    sortBy        = 'Name';
    sortDirection = 'asc';

    @track draftValues = [];

    isLoading  = true;
    error;
    records    = [];
    totalCount = 0;

    // Stored so refreshApex can flush the cache after mutations
    _wiredResult;

    // =========================================================================
    // WIRE — reactive read
    // =========================================================================

    @wire(getRecords, {
        pageSize:      '$pageSize',
        pageNumber:    '$_pageNumber',
        sortBy:        '$sortBy',
        sortDirection: '$sortDirection',
        searchTerm:    '$_searchTerm'
    })
    wiredGetRecords(result) {
        this._wiredResult = result;
        this.isLoading    = false;

        const { data, error } = result;
        if (data) {
            this.records    = data.records;
            this.totalCount = data.totalCount;
            this.error      = undefined;
        } else if (error) {
            this.error   = this._reduceErrors(error);
            this.records = [];
        }
    }

    // =========================================================================
    // GETTERS
    // =========================================================================

    get totalPages()  { return Math.ceil(this.totalCount / this.pageSize) || 1; }
    get pageNumber()  { return this._pageNumber; }
    get isFirstPage() { return this._pageNumber <= 1; }
    get isLastPage()  { return this._pageNumber >= this.totalPages; }
    get pageInfo()    { return `Page ${this._pageNumber} of ${this.totalPages}`; }
    get hasNoData()   { return !this.isLoading && (!this.records || this.records.length === 0); }
    get showTable()   { return !this.isLoading && !this.error; }

    /** Only render the pagination footer when there is more than one page. */
    get hasPagination() { return this.totalPages > 1; }

    /** Columns with the row-action column appended once. */
    get columnsWithActions() {
        if (!this.columns || this.columns.length === 0) return [];
        const hasActions = this.columns.some(c => c.type === 'action');
        if (hasActions) return this.columns;
        return [
            ...this.columns,
            { type: 'action', typeAttributes: { rowActions: ROW_ACTIONS } }
        ];
    }

    // =========================================================================
    // SORTING
    // =========================================================================

    handleSort(event) {
        this.sortBy        = event.detail.fieldName;
        this.sortDirection = event.detail.sortDirection;
        this._pageNumber   = 1;   // reset to page 1 on sort change
        this.isLoading     = true;
    }

    // =========================================================================
    // PAGINATION
    // =========================================================================

    handlePreviousPage() {
        if (this._pageNumber > 1) {
            this._pageNumber -= 1;
            this.isLoading    = true;
        }
    }

    handleNextPage() {
        if (this._pageNumber < this.totalPages) {
            this._pageNumber += 1;
            this.isLoading    = true;
        }
    }

    // =========================================================================
    // INLINE EDITING
    // =========================================================================

    handleCellChange(event) {
        this.draftValues = event.detail.draftValues;
    }

    async handleSave(event) {
        const draftList = event.detail.draftValues;
        this.isLoading  = true;

        try {
            await updateRecords({ records: draftList });
            this.draftValues = [];
            this._showToast('Success', 'Records updated successfully.', 'success');
            await refreshApex(this._wiredResult);
        } catch (error) {
            this._showToast('Error', this._reduceErrors(error), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    handleCancel() {
        this.draftValues = [];
    }

    // =========================================================================
    // ROW ACTIONS
    // =========================================================================

    handleRowAction(event) {
        const actionName = event.detail.action.name;
        const row        = event.detail.row;

        switch (actionName) {
            case 'view':
                this._navigateTo(row.Id, 'view');
                break;
            case 'edit':
                this._navigateTo(row.Id, 'edit');
                break;
            case 'delete':
                this._confirmAndDelete(row);
                break;
            default:
                break;
        }
    }

    _navigateTo(recordId, actionName) {
        this[NavigationMixin.Navigate]({
            type: 'standard__recordPage',
            attributes: { recordId, actionName }
        });
    }

    async _confirmAndDelete(row) {
        // eslint-disable-next-line no-alert
        if (!confirm(`Delete "${row.Name}"? This cannot be undone.`)) return;

        this.isLoading = true;
        try {
            await deleteRecords({ recordIds: [row.Id] });
            this._showToast('Success', `"${row.Name}" deleted.`, 'success');
            await refreshApex(this._wiredResult);
        } catch (error) {
            this._showToast('Error', this._reduceErrors(error), 'error');
        } finally {
            this.isLoading = false;
        }
    }

    // =========================================================================
    // REFRESH
    // =========================================================================

    async handleRefresh() {
        this.isLoading = true;
        try {
            await refreshApex(this._wiredResult);
        } finally {
            this.isLoading = false;
        }
    }

    // =========================================================================
    // UTILITIES
    // =========================================================================

    _showToast(title, message, variant) {
        this.dispatchEvent(new ShowToastEvent({ title, message, variant }));
    }

    _reduceErrors(errors) {
        if (!Array.isArray(errors)) errors = [errors];
        return errors
            .filter(Boolean)
            .map(e => e?.body?.message ?? e?.message ?? JSON.stringify(e))
            .join(', ');
    }
}
